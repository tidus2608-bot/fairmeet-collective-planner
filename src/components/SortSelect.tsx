import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SORT_OPTIONS, type SortKey } from '@/lib/score';

interface Props {
  value: SortKey;
  onChange: (v: SortKey) => void;
  showRating?: boolean;
}

export default function SortSelect({ value, onChange, showRating = true }: Props) {
  const options = SORT_OPTIONS.filter((o) => showRating || o.value !== 'rating');
  return (
    <Select value={value} onValueChange={(v) => onChange(v as SortKey)}>
      <SelectTrigger className="h-8 w-[210px] text-xs" aria-label="Sort venues by">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="text-xs">
            Sort: {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
