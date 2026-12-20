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
      <SelectTrigger className="h-10 w-[220px] rounded-small text-label-large" aria-label="Sort venues by">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="h-10 text-body-medium">
            Sort: {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
