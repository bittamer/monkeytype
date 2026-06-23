import { homedir } from "node:os";
import path from "node:path";

export type DataPathOptions = {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  home?: string;
  dataDir?: string;
};

export type TuiDataPaths = {
  dataDir: string;
  databasePath: string;
};

export function resolveTuiDataPaths(
  options: DataPathOptions = {},
): TuiDataPaths {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const paths = platform === "win32" ? path.win32 : path;
  const dataDir =
    options.dataDir ??
    env["MONKEYTYPE_TUI_DATA_DIR"] ??
    defaultDataDir({
      env,
      platform,
      home: options.home ?? homedir(),
    });
  const resolvedDataDir = paths.resolve(dataDir);

  return {
    dataDir: resolvedDataDir,
    databasePath: paths.join(resolvedDataDir, "monkeytype-tui.sqlite"),
  };
}

function defaultDataDir(input: {
  env: NodeJS.ProcessEnv;
  platform: NodeJS.Platform;
  home: string;
}): string {
  const paths = input.platform === "win32" ? path.win32 : path;
  if (input.platform === "win32") {
    return paths.join(
      absoluteEnvPath(input.env["APPDATA"], paths) ??
        paths.join(input.home, "AppData", "Roaming"),
      "monkeytype-tui",
    );
  }
  if (input.platform === "darwin") {
    return paths.join(
      input.home,
      "Library",
      "Application Support",
      "monkeytype-tui",
    );
  }
  return paths.join(
    absoluteEnvPath(input.env["XDG_DATA_HOME"], paths) ??
      paths.join(input.home, ".local", "share"),
    "monkeytype-tui",
  );
}

function absoluteEnvPath(
  value: string | undefined,
  paths: { isAbsolute(value: string): boolean },
): string | undefined {
  if (value === undefined || !paths.isAbsolute(value)) return undefined;
  return value;
}
