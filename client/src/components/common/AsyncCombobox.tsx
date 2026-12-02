// components/common/AsyncCombobox.tsx
// A searchable picker that queries the server as you type (not just the first page).
import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { cn } from "@/lib/utils";

export interface ComboOption {
  value: string;
  label: string;
  description?: string;
}

interface AsyncComboboxProps {
  /** React Query key prefix, e.g. "visitor-options". */
  queryKey: string;
  /** Fetches up to a handful of options matching the search text. */
  fetchOptions: (search: string) => Promise<ComboOption[]>;
  value: string;
  /** The currently selected option, so its label shows before any search. */
  selected?: ComboOption | null;
  onChange: (option: ComboOption | null) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  id?: string;
  disabled?: boolean;
  invalid?: boolean;
}

const AsyncCombobox: React.FC<AsyncComboboxProps> = ({
  queryKey,
  fetchOptions,
  value,
  selected,
  onChange,
  placeholder = "Select...",
  searchPlaceholder = "Type to search...",
  emptyText = "No results found.",
  id,
  disabled,
  invalid,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search.trim(), 300);

  const { data: options = [], isFetching, isError } = useQuery({
    queryKey: [queryKey, debounced],
    queryFn: () => fetchOptions(debounced),
    enabled: open,
    staleTime: 30_000,
  });

  const label = selected?.value === value ? selected.label : options.find((o) => o.value === value)?.label;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={cn(
            "w-full justify-between font-normal",
            !label && "text-muted-foreground",
            invalid && "border-destructive",
          )}
        >
          <span className="truncate">{label ?? placeholder}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        {/* Filtering happens on the server, so cmdk's own filter is off. */}
        <Command shouldFilter={false}>
          <CommandInput placeholder={searchPlaceholder} value={search} onValueChange={setSearch} />
          <CommandList>
            {isFetching && (
              <div className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Searching...
              </div>
            )}
            {!isFetching && isError && (
              <div className="py-4 text-center text-sm text-destructive">Could not load options.</div>
            )}
            {!isFetching && !isError && <CommandEmpty>{emptyText}</CommandEmpty>}
            {!isFetching && options.length > 0 && (
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={option.value}
                    onSelect={() => {
                      onChange(option.value === value ? null : option);
                      setOpen(false);
                    }}
                  >
                    <Check className={cn("mr-2 h-4 w-4", option.value === value ? "opacity-100" : "opacity-0")} />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate">{option.label}</span>
                      {option.description && (
                        <span className="truncate text-xs text-muted-foreground">{option.description}</span>
                      )}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export default AsyncCombobox;
