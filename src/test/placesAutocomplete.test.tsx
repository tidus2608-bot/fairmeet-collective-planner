import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PlacesAutocomplete from '@/components/PlacesAutocomplete';

describe('PlacesAutocomplete', () => {
  it('tells the page when the text is edited, so an old pick can be dropped', () => {
    const onEdit = vi.fn();
    render(<PlacesAutocomplete onSelect={() => {}} onEdit={onEdit} defaultValue="Hoan Kiem Lake" />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Hoan Kiem Lak' } });
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
