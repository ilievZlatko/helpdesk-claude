import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  UserRole,
  createUserResponseSchema,
  createUserSchema,
  currentUserSchema,
  updateUserResponseSchema,
  updateUserSchema,
  userListResponseSchema,
  type CreateUserInput,
  type CreateUserResponse,
  type CurrentUser,
  type UpdateUserInput,
  type UpdateUserResponse,
  type UserListResponse,
} from '@helpdesk/shared';
import { Roles, Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { SESSION_AUTH } from '../api-docs.js';
import type { Auth } from '../auth/auth.js';
import { UsersService } from './users.service.js';

@Controller('users')
@ApiCookieAuth(SESSION_AUTH)
@ApiUnauthorizedResponse({ description: 'Not signed in.' })
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  /** All users, for the admin's user list. Agents get 403. */
  @Get()
  @Roles([UserRole.Admin])
  @ApiOperation({
    summary: 'List users (admins)',
    description: 'Every user, by name, with role and status.',
  })
  @ApiOkResponse({ standardSchema: userListResponseSchema })
  @ApiForbiddenResponse({ description: 'Not an admin.' })
  async list(): Promise<UserListResponse> {
    return userListResponseSchema.parse({ users: await this.users.list() });
  }

  /**
   * Creates an agent with an initial password. Admins only; 400 for an
   * invalid body, 409 when the email is taken.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles([UserRole.Admin])
  @ApiOperation({
    summary: 'Create an agent (admins)',
    description: 'Creates an agent who can sign in with the initial password.',
  })
  @ApiCreatedResponse({ standardSchema: createUserResponseSchema })
  @ApiBadRequestResponse({ description: 'An invalid body.' })
  @ApiForbiddenResponse({ description: 'Not an admin.' })
  @ApiConflictResponse({ description: 'The email is taken.' })
  async create(
    @Body({
      schema: createUserSchema,
      pipes: [StandardSchemaValidationPipe],
    })
    body: CreateUserInput,
  ): Promise<CreateUserResponse> {
    return createUserResponseSchema.parse({
      user: await this.users.create(body),
    });
  }

  /**
   * Updates a user's name and email, and their password when the body has a
   * non-empty one. Admins only; 400 for an invalid body, 404 for an unknown
   * id, 409 when the email belongs to another user.
   */
  @Patch(':id')
  @Roles([UserRole.Admin])
  @ApiOperation({
    summary: 'Update a user (admins)',
    description:
      'Changes the name and email, and the password when the body has a non-empty one.',
  })
  @ApiOkResponse({ standardSchema: updateUserResponseSchema })
  @ApiBadRequestResponse({ description: 'An invalid body.' })
  @ApiForbiddenResponse({ description: 'Not an admin.' })
  @ApiNotFoundResponse({ description: 'No such user.' })
  @ApiConflictResponse({ description: 'The email belongs to another user.' })
  async update(
    @Param('id') id: string,
    @Body({
      schema: updateUserSchema,
      pipes: [StandardSchemaValidationPipe],
    })
    body: UpdateUserInput,
  ): Promise<UpdateUserResponse> {
    return updateUserResponseSchema.parse({
      user: await this.users.update(id, body),
    });
  }

  /**
   * Soft-deletes a user (see `UsersService.delete`). Admins only; 204 on
   * success, 403 when the target is an admin, 404 for an unknown or already
   * deleted id.
   */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles([UserRole.Admin])
  @ApiOperation({
    summary: 'Delete an agent (admins)',
    description:
      'A soft delete: their sessions end, their open and resolved tickets go back to the queue, and their email stays taken.',
  })
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiForbiddenResponse({
    description: 'Not an admin, or the user is an admin.',
  })
  @ApiNotFoundResponse({ description: 'No such user, or already deleted.' })
  async delete(@Param('id') id: string): Promise<void> {
    await this.users.delete(id);
  }

  /**
   * The signed-in user. The global AuthGuard has already loaded the session
   * (and user) from the database, so this needs no extra query.
   */
  @Get('me')
  @ApiOperation({ summary: 'Get the signed-in user' })
  @ApiOkResponse({ standardSchema: currentUserSchema })
  me(@Session() session: UserSession<Auth>): CurrentUser {
    const { id, name, email, role, image } = session.user;
    return currentUserSchema.parse({
      id,
      name,
      email,
      role,
      image: image ?? null,
    });
  }
}
