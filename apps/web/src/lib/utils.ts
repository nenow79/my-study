import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const pluralRules = new Intl.PluralRules("pl");

export function formatFragments(count: number): string {
  const form = pluralRules.select(count);
  const noun = form === "one" ? "fragment" : form === "few" ? "fragmenty" : "fragmentów";
  return `${count} ${noun}`;
}
