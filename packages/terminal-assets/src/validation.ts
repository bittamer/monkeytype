export class AssetValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "AssetValidationError";
  }
}

export function assertStringArray(value: unknown, name: string): string[] {
  if (
    !Array.isArray(value) ||
    !value.every((item) => typeof item === "string")
  ) {
    throw new AssetValidationError(`${name} must be an array of strings`);
  }
  return value;
}

export function assertOptionalStringArray(
  value: unknown,
  name: string,
): string[] | undefined {
  if (value === undefined) return undefined;
  return assertStringArray(value, name);
}

export function assertOptionalStringPairArray(
  value: unknown,
  name: string,
): [string, string][] | undefined {
  if (value === undefined) return undefined;
  if (
    !Array.isArray(value) ||
    !value.every(
      (item) =>
        Array.isArray(item) &&
        item.length === 2 &&
        typeof item[0] === "string" &&
        item[0].length > 0 &&
        typeof item[1] === "string",
    )
  ) {
    throw new AssetValidationError(`${name} must be an array of string pairs`);
  }
  return value as [string, string][];
}

export function assertObject(
  value: unknown,
  name: string,
): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new AssetValidationError(`${name} must be an object`);
  }
  return value as Record<string, unknown>;
}

export function assertString(value: unknown, name: string): string {
  if (typeof value !== "string") {
    throw new AssetValidationError(`${name} must be a string`);
  }
  return value;
}

export function assertOptionalString(
  value: unknown,
  name: string,
): string | undefined {
  if (value === undefined) return undefined;
  return assertString(value, name);
}

export function assertNumber(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new AssetValidationError(`${name} must be a finite number`);
  }
  return value;
}

export function assertOptionalBoolean(
  value: unknown,
  name: string,
): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") {
    throw new AssetValidationError(`${name} must be a boolean`);
  }
  return value;
}
