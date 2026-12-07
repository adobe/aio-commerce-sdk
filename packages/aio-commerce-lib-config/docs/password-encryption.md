# Password Field Encryption

The config library supports secure storage of password-type configuration fields through automatic encryption and decryption. This feature ensures that sensitive credentials are never stored in plain text.

## Overview

When you define a configuration field with `type: "password"` in your schema, the library automatically:

- **Encrypts** the value when storing it using `setConfiguration`
- **Decrypts** the value when retrieving it using `getConfiguration` or `getConfigurationByKey`

All encryption uses AES-256-GCM, a secure and industry-standard encryption algorithm with authenticated encryption.

## Setup

### 1. Define Password Fields in Your Schema

First, define fields with `type: "password"` in your configuration schema:

```json
[
  {
    "name": "api_key",
    "type": "password",
    "label": "API Key",
    "description": "Your secret API key"
  },
  {
    "name": "database_password",
    "type": "password",
    "label": "Database Password",
    "description": "Password for database connection"
  }
]
```

### 2. Generate an Encryption Key

Run the following command at the root of your project to generate an encryption key and write it to your `.env` file. It comes with the aio plugin `@adobe/aio-cli-plugin-commerce` (`aio plugins install @adobe/aio-cli-plugin-commerce`):

```bash
aio commerce app config encryption setup
```

`aio commerce app sync` also creates the key when a config field is a password and the key is missing.

### 3. Validate the Encryption Key

To verify that your key is present and correctly formatted, run:

```bash
aio commerce app config encryption doctor
```

This is useful if you want to provide a custom encryption key for your project, instead of relying on the automatically generated key.

### Alternative: Manual Key Generation

If you need to generate a key manually (e.g., you don't have a `.env` file yet or need to generate keys for different environments), you can use the exported `generateEncryptionKey` utility:

```typescript
import { generateEncryptionKey } from "@adobe/aio-commerce-lib-config";

const key = generateEncryptionKey();
console.log("Add this to your .env file:");
console.log(`AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=${key}`);
```

Then manually add the key to your `.env` file:

```bash
AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=your_generated_64_character_hex_key_here
```

You can also validate a key value directly using `validateEncryptionKey`, which throws if the key is missing or incorrectly formatted:

```typescript
import { validateEncryptionKey } from "@adobe/aio-commerce-lib-config";

// Throws if the key is not valid
validateEncryptionKey(process.env.AIO_COMMERCE_CONFIG_ENCRYPTION_KEY);
```

**Important Security Notes:**

- Never commit the `.env` file to version control
- Keep the encryption key secure and only accessible in the app runtime context
- The key must be exactly 64 hexadecimal characters (32 bytes for AES-256)
- Store the key securely in your deployment environment
- **Encryption is strictly enforced**: operations will fail if the key is not configured (passwords are never stored in plain text)

## Usage

### Setting Password Values

> [!NOTE]
>
> A valid encryption key must be configured, or the operation will throw an error.

Password values are automatically encrypted when you set them.

```typescript
import { setConfiguration, byScopeId } from "@adobe/aio-commerce-lib-config";

// The password will be encrypted before storage
// You need to make sure to pass in the encryption key to the setConfiguration function
await setConfiguration(
  {
    config: [
      { name: "api_key", value: "my-secret-api-key" },
      { name: "database_password", value: "super-secret-password" },
    ],
  },
  byScopeId("scope-123"),
  {
    encryptionKey: "your-encryption-key-here",
  },
);
```

**Error Handling Example:**

```typescript
try {
  await setConfiguration(
    {
      config: [{ name: "api_key", value: "my-secret-api-key" }],
    },
    byScopeId("scope-123"),
    {
      encryptionKey: "your-encryption-key-here",
    },
  );
} catch (error) {
  // Will throw if the encryption key is not given
  console.error("Failed to save configuration:", error.message);
}
```

### Getting Password Values

Password values are automatically decrypted when you retrieve them:

```typescript
import { getConfiguration, byScopeId } from "@adobe/aio-commerce-lib-config";

// The password will be decrypted before being returned
const config = await getConfiguration(byScopeId("scope-123"), {
  encryptionKey: "your-encryption-key-here",
});

// Use the decrypted password
const apiKey = config.config.find((c) => c.name === "api_key")?.value;
console.log(apiKey); // "my-secret-api-key" (decrypted)
```

### Getting a Specific Password Value

```typescript
import {
  getConfigurationByKey,
  byScopeId,
} from "@adobe/aio-commerce-lib-config";

// Get and decrypt a specific password field
const result = await getConfigurationByKey("api_key", byScopeId("scope-123"), {
  encryptionKey: "your-encryption-key-here",
});

if (result.config) {
  console.log(result.config.value); // "my-secret-api-key" (decrypted)
}
```

## How It Works

### Encryption Process

1. When you call `setConfiguration` with a password field:
   - The library checks the schema to identify password-type fields
   - For each password field, it encrypts the value using AES-256-GCM
   - A random initialization vector (IV) is generated for each encryption
   - An authentication tag is generated to verify data integrity
   - The encrypted value is stored with the format: `enc:IV:AUTH_TAG:ENCRYPTED_DATA`

### Decryption Process

1. When you call `getConfiguration` or `getConfigurationByKey`:
   - The library checks the schema to identify password-type fields
   - For each password field with an encrypted value (starts with `enc:`):
   - It extracts the IV, authentication tag, and encrypted data
   - Verifies the authentication tag to ensure data integrity
   - Decrypts the value using the encryption key from the environment
   - Returns the plain text password

### Storage Format

Encrypted passwords are stored in the following format:

```
enc:INITIALIZATION_VECTOR:AUTH_TAG:ENCRYPTED_DATA
```

For example:

```
enc:a1b2c3d4e5f6g7h8:i9j0k1l2m3n4o5p6:q7r8s9t0u1v2w3x4y5z6a7b8c9d0e1f2g3h4i5j6
```

## Security Best Practices

### 1. Environment Variable Management

- **Never hardcode** the encryption key in your source code
- **Never commit** the `.env` file to version control
- Use a `.env.dist` file with placeholder values:

```bash
# .env.dist
AIO_COMMERCE_CONFIG_ENCRYPTION_KEY=your_key_here
```

### 2. Key Rotation

To rotate your encryption key:

1. Generate a new key using `generateEncryptionKey()`
2. Decrypt all existing passwords with the old key
3. Update `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` with the new key
4. Re-encrypt all passwords with the new key

```typescript
import {
  generateEncryptionKey,
  getConfiguration,
  setConfiguration,
} from "@adobe/aio-commerce-lib-config";

// 1. Get all configs with old key
const oldConfig = await getConfiguration(byScopeId("scope-123"), {
  encryptionKey: "your-old-encryption-key-here",
});

// 2. Generate and set new key
const newKey = generateEncryptionKey();

// 3. Re-save configs (will encrypt with new key)
await setConfiguration({ config: oldConfig.config }, byScopeId("scope-123"), {
  encryptionKey: newKey,
});
```

### 3. Access Control

- Limit access to the `.env` file to only the application runtime
- Use secure secret management services in production (e.g., AWS Secrets Manager, Azure Key Vault)
- Ensure the encryption key is only available in the app context

## Encryption Requirements

### Strict Encryption Enforcement

Password encryption is **strictly enforced**:

**At Runtime:**

- Setting a password field **requires** a valid encryption key, the operation will throw an error if the key is missing
- Getting encrypted passwords **requires** a valid encryption key to decrypt
- **No plain text fallback exists** - this ensures passwords are never stored unencrypted

This strict enforcement is a **security feature** to prevent accidentally storing passwords in plain text under any circumstances.
