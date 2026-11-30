import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStoredViewMode } from '@/lib/view-mode';
import { ViewModeToggle } from '../view-mode-toggle';

const KEY = 'test-view';

describe('ViewModeToggle', () => {
  it('marks the current view and switches', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ViewModeToggle value="table" onChange={onChange} />);

    expect(screen.getByRole('button', { name: 'Table view' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Card view' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await user.click(screen.getByRole('button', { name: 'Card view' }));
    expect(onChange).toHaveBeenCalledWith('grid');
  });
});

describe('useStoredViewMode', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('defaults to the fallback and remembers the choice', () => {
    const { result } = renderHook(() => useStoredViewMode(KEY));
    expect(result.current[0]).toBe('table');
    act(() => result.current[1]('grid'));
    expect(result.current[0]).toBe('grid');
    expect(localStorage.getItem(KEY)).toBe('grid');
  });

  it('starts from the stored choice and ignores junk', () => {
    localStorage.setItem(KEY, 'grid');
    expect(renderHook(() => useStoredViewMode(KEY)).result.current[0]).toBe(
      'grid',
    );
    localStorage.setItem(KEY, 'list');
    expect(
      renderHook(() => useStoredViewMode(KEY, 'grid')).result.current[0],
    ).toBe('grid');
  });

  it('still works when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useStoredViewMode(KEY));
    expect(result.current[0]).toBe('table');
    act(() => result.current[1]('grid'));
    expect(result.current[0]).toBe('grid');
  });
});
