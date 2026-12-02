// components/visitors/VisitorFields.tsx
// The visitor inputs, shared by the visitor form and the "new visitor" part of the booking form.
// Rendered inside a react-hook-form <Form>; `prefix` points at a nested object, e.g. "visitor".
import React from "react";
import { useFormContext } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import type { VisitorFormValues } from "@/lib/validation";

type Field = { key: keyof VisitorFormValues; label: string; type?: string; required?: boolean; autoComplete?: string };

const NAME_FIELDS: Field[] = [
  { key: "firstname", label: "First name", required: true, autoComplete: "off" },
  { key: "lastname", label: "Last name", required: true, autoComplete: "off" },
];
const CONTACT_FIELDS: Field[] = [
  { key: "email", label: "Email", type: "email", autoComplete: "off" },
  { key: "phone", label: "Phone", type: "tel", autoComplete: "off" },
  { key: "company", label: "Company", autoComplete: "off" },
];
const EXTRA_FIELDS: Field[] = [
  { key: "middlename", label: "Middle name", autoComplete: "off" },
  { key: "address", label: "Address", autoComplete: "off" },
];

interface VisitorFieldsProps {
  prefix?: string;
  /** The booking form leaves out middle name and address to stay short. */
  compact?: boolean;
  autoFocus?: boolean;
}

const VisitorFields: React.FC<VisitorFieldsProps> = ({ prefix, compact, autoFocus }) => {
  const { control } = useFormContext();
  const fields = compact ? [...NAME_FIELDS, ...CONTACT_FIELDS] : [NAME_FIELDS[0], EXTRA_FIELDS[0], NAME_FIELDS[1], ...CONTACT_FIELDS, EXTRA_FIELDS[1]];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {fields.map(({ key, label, type = "text", required, autoComplete }, i) => (
        <FormField
          key={key}
          control={control}
          name={prefix ? `${prefix}.${key}` : key}
          render={({ field }) => (
            <FormItem className={key === "address" || key === "company" ? "sm:col-span-2" : undefined}>
              <FormLabel>
                {label}
                {required && <span className="text-destructive"> *</span>}
              </FormLabel>
              <FormControl>
                <Input
                  type={type}
                  autoComplete={autoComplete}
                  autoFocus={autoFocus && i === 0}
                  {...field}
                  value={field.value ?? ""}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      ))}
    </div>
  );
};

export default VisitorFields;
