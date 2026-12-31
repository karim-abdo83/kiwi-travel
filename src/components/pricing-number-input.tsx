"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

export function PricingNumberInput({
  value,
  onValueChange,
  onClear,
  min,
  max,
  step = 1,
  enforceRange = false,
  deferCommit,
}: {
  value?: number;
  onValueChange: (value: number) => void;
  onClear?: () => void;
  min: number;
  max: number;
  step?: number;
  enforceRange?: boolean;
  deferCommit?: (value: number) => boolean;
}) {
  const [editing, setEditing] = useState<string>();
  const canCommit = (input: HTMLInputElement) =>
    Number.isFinite(input.valueAsNumber) &&
    (!enforceRange ||
      (input.valueAsNumber >= min &&
        input.valueAsNumber <= max &&
        !input.validity.stepMismatch));

  function finishEditing(input: HTMLInputElement) {
    if (!input.value && !input.validity.badInput) onClear?.();
    else if (canCommit(input) && deferCommit?.(input.valueAsNumber))
      onValueChange(input.valueAsNumber);
    setEditing(undefined);
  }

  return (
    <Input
      type="number"
      min={min}
      max={max}
      step={step}
      value={editing ?? value ?? ""}
      onChange={(event) => {
        const input = event.currentTarget;
        setEditing(input.value);
        if (canCommit(input) && !deferCommit?.(input.valueAsNumber)) {
          onValueChange(input.valueAsNumber);
        }
      }}
      onBlur={(event) => finishEditing(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || editing === undefined) return;
        // Commit the field before a booking can submit with the previous selection.
        event.preventDefault();
        finishEditing(event.currentTarget);
      }}
    />
  );
}
