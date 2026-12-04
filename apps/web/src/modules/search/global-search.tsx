import { useEffect, useId, useRef, useState } from 'react';
import type { TicketListItem } from '@helpdesk/shared';
import {
  ArrowRightIcon,
  CircleNotchIcon,
  MagnifyingGlassIcon,
} from '@phosphor-icons/react';
import { useNavigate } from 'react-router';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { TicketStatusDot } from '@/modules/tickets/ticket-badges';
import { ticketStatusLabels } from '@/modules/tickets/ticket-labels';
import { ticketPath } from '@/modules/tickets/ticket-paths';
import {
  SEARCH_MIN_LENGTH,
  ticketSearchPath,
  useTicketSearch,
} from './ticket-search';
import { useDebouncedValue } from './use-debounced-value';

/** Wait after the last keystroke before searching. */
const DEBOUNCE_MS = 250;

/** Whether shortcuts read ⌘ (Apple devices) or Ctrl. */
const isApple =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.userAgent);

/** One choice in the results menu: a ticket, or "See all results". */
type SearchOption =
  | { kind: 'ticket'; ticket: TicketListItem; path: string }
  | { kind: 'all'; total: number; path: string };

/**
 * The header's search field, like Spotlight: typing searches tickets (by
 * subject, requester name or email) and shows the first matches in a glass
 * menu. ↑/↓ choose, Enter opens the chosen ticket (or, with none chosen,
 * every result on the tickets page), Esc closes the menu, then clears the
 * field. ⌘K / Ctrl+K focuses it from anywhere.
 */
export function GlobalSearch({ className }: { className?: string }) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const query = term.trim();
  const debounced = useDebouncedValue(query, DEBOUNCE_MS);
  const search = useTicketSearch(debounced);
  const page = search.data;

  const options: SearchOption[] = page
    ? [
        ...page.tickets.map((ticket) => ({
          kind: 'ticket' as const,
          ticket,
          path: ticketPath(ticket.id),
        })),
        ...(page.total > 0
          ? [
              {
                kind: 'all' as const,
                total: page.total,
                path: ticketSearchPath(debounced),
              },
            ]
          : []),
      ]
    : [];
  const activeIndex = active < options.length ? active : -1;
  const showMenu = open && query.length >= SEARCH_MIN_LENGTH;
  const searching = query !== debounced || search.isFetching;

  // ⌘K / Ctrl+K focuses the field from anywhere, as in macOS apps.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const go = (path: string) => {
    setTerm('');
    setOpen(false);
    setActive(-1);
    inputRef.current?.blur();
    void navigate(path);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setOpen(true);
        setActive(Math.min(activeIndex + 1, options.length - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActive(Math.max(activeIndex - 1, -1));
        break;
      case 'Enter': {
        event.preventDefault();
        const option = options[activeIndex];
        if (option) go(option.path);
        else if (query) go(ticketSearchPath(query));
        break;
      }
      case 'Escape':
        event.preventDefault();
        if (showMenu) setOpen(false);
        else setTerm('');
        setActive(-1);
        break;
    }
  };

  const optionId = (index: number) => `${listId}-option-${index}`;

  return (
    <div
      className={cn('relative w-full max-w-md', className)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <div className="glass relative rounded-full">
        <MagnifyingGlassIcon
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-label="Search tickets"
          aria-autocomplete="list"
          aria-expanded={showMenu}
          aria-controls={listId}
          aria-activedescendant={
            showMenu && activeIndex >= 0 ? optionId(activeIndex) : undefined
          }
          placeholder="Search tickets…"
          autoComplete="off"
          spellCheck={false}
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="peer h-10 rounded-full bg-transparent pr-14 pl-9 focus-visible:bg-transparent md:text-[0.875rem] [&::-webkit-search-cancel-button]:hidden"
        />
        {searching && showMenu ? (
          <CircleNotchIcon
            aria-hidden
            className="absolute top-1/2 right-4 size-4 -translate-y-1/2 animate-spin text-muted-foreground motion-reduce:animate-none"
          />
        ) : (
          !term && (
            <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-md bg-fill px-1.5 py-0.5 font-sans text-[0.6875rem] text-muted-foreground peer-focus:hidden sm:block">
              {isApple ? '⌘K' : 'Ctrl K'}
            </kbd>
          )
        )}
      </div>

      {showMenu && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl p-1.5 shadow-apple-lg glass-thick">
          <p
            role="status"
            className="px-3 py-2 text-sm text-muted-foreground empty:hidden"
          >
            {search.isError
              ? 'Search failed. Try again.'
              : !page
                ? 'Searching…'
                : page.total === 0 && !searching
                  ? `No tickets match “${debounced}”.`
                  : ''}
          </p>
          <div
            id={listId}
            role="listbox"
            aria-label="Tickets found"
            className="flex flex-col gap-0.5"
          >
            {options.map((option, index) => (
              <div
                key={option.kind === 'ticket' ? option.ticket.id : 'all'}
                id={optionId(index)}
                role="option"
                aria-selected={index === activeIndex}
                // Keeps focus in the field, so the menu stays open.
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => setActive(index)}
                onClick={() => go(option.path)}
                className={cn(
                  'group flex cursor-default items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors duration-100',
                  option.kind === 'all' && 'mt-1 text-tint',
                  index === activeIndex && 'bg-primary text-primary-foreground',
                )}
              >
                {option.kind === 'ticket' ? (
                  <TicketOption
                    ticket={option.ticket}
                    active={index === activeIndex}
                  />
                ) : (
                  <>
                    <span className="flex-1">
                      See all {option.total}{' '}
                      {option.total === 1 ? 'result' : 'results'}
                    </span>
                    <ArrowRightIcon aria-hidden className="size-4" />
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** A ticket in the results: subject, then requester and status. */
function TicketOption({
  ticket,
  active,
}: {
  ticket: TicketListItem;
  active: boolean;
}) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate font-medium">{ticket.subject}</span>
      <span
        className={cn(
          'flex min-w-0 items-center gap-1.5 text-xs',
          active ? 'text-primary-foreground/80' : 'text-muted-foreground',
        )}
      >
        <span className="truncate">
          {ticket.requesterName ?? ticket.requesterEmail}
        </span>
        <span aria-hidden>·</span>
        <TicketStatusDot status={ticket.status} />
        <span className="shrink-0">{ticketStatusLabels[ticket.status]}</span>
      </span>
    </span>
  );
}
