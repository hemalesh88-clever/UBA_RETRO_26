import { MagnifyingGlass, X } from '@phosphor-icons/react';

interface StructuredSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  compact?: boolean;
}

/**
 * Consistent search box with a structured circular icon badge on the left
 * and an accessible one-tap clear button when text is entered.
 */
export default function StructuredSearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel,
  className = '',
  compact = false,
}: StructuredSearchInputProps) {
  return (
    <div
      className={`group flex items-center rounded-xl bg-cream border border-stone focus-within:border-forest focus-within:bg-cream-surface focus-within:ring-2 focus-within:ring-forest/15 transition-all ${
        compact ? 'h-9 px-1.5' : 'h-10 sm:h-11 px-1.5'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`rounded-full bg-forest/10 text-forest group-focus-within:bg-forest group-focus-within:text-gold flex items-center justify-center flex-shrink-0 transition-colors ${
          compact ? 'w-6 h-6' : 'w-7 h-7'
        }`}
      >
        <MagnifyingGlass className={compact ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5 sm:w-4 sm:h-4'} />
      </span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className={`flex-1 min-w-0 bg-transparent border-0 outline-none text-charcoal placeholder:text-charcoal-muted px-2.5 ${
          compact ? 'text-xs' : 'text-xs sm:text-sm'
        }`}
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="w-6 h-6 rounded-full text-charcoal-muted hover:text-forest hover:bg-stone/50 inline-flex items-center justify-center flex-shrink-0 transition-colors mr-0.5"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
