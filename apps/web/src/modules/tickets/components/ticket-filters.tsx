import {
  ColumnFilter,
  OptionsFilterInput,
  TextFilterInput,
} from '@/components/column-filter';
import type { ServerColumnFilterProps } from '@/lib/server-table';

type Option = { value: string; label: string };

/** A filter that keeps tickets with one of `options`. */
export function optionsFilter(options: readonly Option[]) {
  return function OptionsFilter({
    label,
    value,
    onChange,
    trigger,
    triggerClassName,
  }: ServerColumnFilterProps) {
    const current = value as string | undefined;
    return (
      <ColumnFilter
        label={label}
        value={current}
        onChange={onChange}
        trigger={trigger}
        triggerClassName={triggerClassName}
        activeLabel={options.find((option) => option.value === current)?.label}
      >
        {(draft, setDraft) => (
          <OptionsFilterInput
            label={label}
            options={options}
            value={draft}
            onChange={setDraft}
          />
        )}
      </ColumnFilter>
    );
  };
}

/** Like `optionsFilter`, for values that are numbers (e.g. days). */
export function numericOptionsFilter(options: readonly Option[]) {
  const Filter = optionsFilter(options);
  return function NumericOptionsFilter(props: ServerColumnFilterProps) {
    return (
      <Filter
        {...props}
        value={props.value === undefined ? undefined : String(props.value)}
        onChange={(next) =>
          props.onChange(next === undefined ? undefined : Number(next))
        }
      />
    );
  };
}

/** A text search, e.g. on the subject and requester. */
export function searchFilter(inputLabel: string) {
  return function SearchFilter({
    label,
    value,
    onChange,
    trigger,
    triggerClassName,
  }: ServerColumnFilterProps) {
    return (
      <ColumnFilter
        label={label}
        value={value as string | undefined}
        onChange={onChange}
        width="wide"
        trigger={trigger}
        triggerClassName={triggerClassName}
        activeLabel={value as string | undefined}
      >
        {(draft, setDraft) => (
          <TextFilterInput
            label={inputLabel}
            placeholder={inputLabel}
            value={draft}
            onChange={setDraft}
          />
        )}
      </ColumnFilter>
    );
  };
}
