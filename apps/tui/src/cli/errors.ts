export class CliRuntimeError extends Error {
  public readonly exitCode = 1;

  public constructor(message: string) {
    super(message);
    this.name = "CliRuntimeError";
  }
}

export function cliRuntimeError(
  message: string,
  error: unknown,
): CliRuntimeError {
  return new CliRuntimeError(`${message}: ${errorMessage(error)}`);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
