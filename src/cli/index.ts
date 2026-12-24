#!/usr/bin/env node
// `haex`: extension development tools of @haex-space/vault-sdk

import { Command } from "commander";
import * as fs from "fs/promises";
import * as path from "path";
import { ExtensionSigner, EXTENSION_FILE_EXTENSION } from "~/crypto/signing";
import { existsSync } from "fs";
import { writeKeypairAsync } from "./keypair";

const program = new Command();

program
  .name("haex")
  .description("haex extension development tools")
  .version("1.0.0");

program
  .command("init")
  .description("Initialize a new haex extension in your project")
  .option("-n, --name <name>", "Extension name (written to package.json)")
  .option("-d, --description <desc>", "Extension description")
  .option("--author <author>", "Extension author")
  .option("--dir <dir>", "Extension directory", "./haextension")
  .action(async (options) => {
    try {
      const cwd = process.cwd();
      const extDir = path.resolve(cwd, options.dir);

      // Check if haextension directory already exists
      if (existsSync(extDir)) {
        console.error(`❌ Directory ${options.dir} already exists!`);
        process.exit(1);
      }

      // Read package.json if it exists
      interface PackageJson {
        name?: string;
        description?: string;
        scripts?: Record<string, string>;
        build?: string;
      }
      let packageJson: PackageJson = {};
      const packageJsonPath = path.join(cwd, "package.json");
      if (existsSync(packageJsonPath)) {
        const content = await fs.readFile(packageJsonPath, "utf-8");
        packageJson = JSON.parse(content) as PackageJson;
      }

      console.log("🚀 Initializing haex extension...\n");

      // 1. Create haextension directory
      await fs.mkdir(extDir, { recursive: true });
      console.log(`✓ Created directory: ${options.dir}`);

      // 2. Generate keypair
      const publicKey = await writeKeypairAsync(extDir);
      console.log("✓ Generated keypair");

      // 3. Create manifest.json (only required fields, optional fields come from package.json)
      const manifest: Record<string, unknown> = {
        publicKey: publicKey,
        permissions: {
          database: [],
          filesystem: [],
          http: [],
          shell: [],
        },
        singleInstance: false,
        displayMode: "auto",
      };

      // Only add description if provided via CLI or not in package.json
      if (options.description) {
        manifest.description = options.description;
      } else if (!packageJson.description) {
        manifest.description = "A haex extension";
      }

      if (options.author) manifest.author = options.author;

      await fs.writeFile(
        path.join(extDir, "manifest.json"),
        JSON.stringify(manifest, null, 2)
      );
      console.log("✓ Created manifest.json");

      // 4. Create/update .gitignore
      const gitignorePath = path.join(cwd, ".gitignore");
      // Remove leading ./ from dir path for gitignore
      const gitignoreDir = options.dir.replace(/^\.\//, '');
      const gitignoreEntries = [
        "\n# haex extension",
        `${gitignoreDir}/private.key`,
        `*${EXTENSION_FILE_EXTENSION}`,
      ];

      if (existsSync(gitignorePath)) {
        const existing = await fs.readFile(gitignorePath, "utf-8");
        if (!existing.includes(`${gitignoreDir}/private.key`)) {
          await fs.appendFile(gitignorePath, gitignoreEntries.join("\n"));
          console.log("✓ Updated .gitignore");
        }
      } else {
        await fs.writeFile(gitignorePath, gitignoreEntries.join("\n"));
        console.log("✓ Created .gitignore");
      }

      // 5. Create haextension.config.json
      const config = {
        dev: {
          port: 5173,
          host: "localhost",
          haextension_dir: options.dir,
        },
        keys: {
          public_key_path: `${options.dir}/public.key`,
          private_key_path: `${options.dir}/private.key`,
        },
        build: {
          distDir: "dist",
        },
      };

      await fs.writeFile(
        path.join(cwd, "haextension.config.json"),
        JSON.stringify(config, null, 2)
      );
      console.log("✓ Created haextension.config.json");

      // 6. Update package.json scripts
      if (existsSync(packageJsonPath)) {
        // The extension's name is always the one in package.json (see `readManifest`).
        if (options.name) packageJson.name = options.name;
        packageJson.scripts = packageJson.scripts || {};
        packageJson.scripts["ext:dev"] =
          packageJson.scripts["ext:dev"] || packageJson.scripts.dev || "vite";
        packageJson.scripts["ext:build"] =
          packageJson.scripts["ext:build"] ||
          `${packageJson.scripts.build || "vite build"} && haex sign dist -k ${options.dir}/private.key`;

        await fs.writeFile(
          packageJsonPath,
          JSON.stringify(packageJson, null, 2)
        );
        console.log("✓ Updated package.json scripts");
      } else if (options.name) {
        console.warn(`⚠ No package.json: set its "name" to ${options.name} once you create it, the bundle takes its name from there`);
      }

      console.log("\n✨ Extension initialized successfully!\n");
      console.log("📝 Next steps:");
      console.log(`  1. Edit ${options.dir}/manifest.json to configure your extension`);
      console.log("  2. Run 'npm run ext:dev' to start development mode");
      console.log("  3. Run 'npm run ext:build' to build and sign your extension");
      console.log("\n⚠️  Important: Never commit your private key:");
      console.log(`   - ${options.dir}/private.key has been added to .gitignore`);
      console.log("   - haextension.config.json is safe to commit (contains only paths)\n");
    } catch (error) {
      console.error("❌ Error:", error);
      process.exit(1);
    }
  });

program
  .command("keygen")
  .description("Generate a new keypair for signing extensions")
  .option("-o, --output <path>", "Output directory", "./haextension")
  .action(async (options) => {
    const keyDir = path.resolve(options.output);
    try {
      await writeKeypairAsync(keyDir);
    } catch (error) {
      console.error(`❌ ${error instanceof Error ? error.message : String(error)}`);
      process.exit(1);
    }

    console.log("✓ Keypair generated:");
    console.log(`  Public:  ${path.join(keyDir, "public.key")}`);
    console.log(`  Private: ${path.join(keyDir, "private.key")}`);
    console.log("\n⚠️  Keep your private key safe and never commit it!");
  });

program
  .command("sign <extension-path>")
  .description("Sign and package an extension")
  .option("-k, --key <path>", "Private key file", "./haextension/private.key")
  .option("-o, --output <path>", `Output path for the ${EXTENSION_FILE_EXTENSION} file`)
  .action(async (extensionPath, options) => {
    try {
      const privateKey = await fs.readFile(options.key, "utf-8");
      const outputPath = await ExtensionSigner.packageExtension(
        extensionPath,
        privateKey.trim(),
        options.output
      );
      console.log(`\n✓ Extension signed and packaged: ${outputPath}`);
    } catch (error) {
      console.error("Error:", error);
      process.exit(1);
    }
  });

program
  .command("verify <file>")
  .description(`Verify a signed ${EXTENSION_FILE_EXTENSION} bundle exactly like the host does`)
  .action(async (file: string) => {
    const result = await ExtensionSigner.verifyPackage(file);
    if (result.valid) {
      const { name, version, publicKey } = result.manifest;
      console.log(`valid: ${String(name)} ${String(version)}, ${result.files.length} files, key ${String(publicKey)}`);
      return;
    }
    const where = result.kind === "file_mismatch" ? ` { path: ${JSON.stringify(result.path)} }` : "";
    console.error(`invalid: ${result.kind}${where}\n  ${result.error}`);
    process.exit(1);
  });

program.parse();
