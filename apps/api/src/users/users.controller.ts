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
import type { Auth } from '../auth/auth.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  /** All users, for the admin's user list. Agents get 403. */
  @Get()
  @Roles([UserRole.Admin])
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
  async delete(@Param('id') id: string): Promise<void> {
    await this.users.delete(id);
  }

  /**
   * The signed-in user. The global AuthGuard has already loaded the session
   * (and user) from the database, so this needs no extra query.
   */
  @Get('me')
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
