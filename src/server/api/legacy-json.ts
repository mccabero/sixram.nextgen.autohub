import { NextResponse } from "next/server";

type Jsonish =
  | string
  | number
  | boolean
  | null
  | Date
  | bigint
  | { toJSON?: () => unknown; toString?: () => string }
  | Jsonish[]
  | { [key: string]: Jsonish | undefined };

function toLegacyValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value ?? null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (Array.isArray(value)) {
    return value.map(toLegacyValue);
  }

  if (typeof value === "object") {
    // Detect Prisma Decimal (decimal.js-light). The constructor name check can fail
    // when bundlers mangle class names, so also check for the {s, e, d} internal shape.
    if (
      "toJSON" in value &&
      typeof (value as any).toJSON === "function" &&
      (
        (value as any).constructor?.name === "Decimal" ||
        ("s" in value && "e" in value && "d" in value && Array.isArray((value as any).d))
      )
    ) {
      return (value as any).toJSON();
    }

    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [
        key,
        toLegacyValue(nestedValue),
      ]),
    );
  }

  return value;
}

export function legacyJson<T extends Jsonish>(data: T, init?: ResponseInit) {
  return NextResponse.json(toLegacyValue(data), init);
}
