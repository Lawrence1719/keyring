import {
  generateCode,
  normalizeSecret,
  parseOtpauthUri,
  secondsRemaining,
} from "../src/totp";
import type { Account } from "../src/types";

// RFC 6238 test secret: ASCII "12345678901234567890"
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

function rfcAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: "test",
    issuer: "RFC",
    label: "test@example.com",
    secret: RFC_SECRET,
    algorithm: "SHA1",
    digits: 8,
    period: 30,
    createdAt: 0,
    ...overrides,
  };
}

describe("generateCode — RFC 6238 test vectors (SHA1, 8 digits, period 30)", () => {
  const vectors: [unixSeconds: number, code: string][] = [
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
  ];

  test.each(vectors)("unix %i → %s", (unixSeconds, code) => {
    expect(generateCode(rfcAccount(), unixSeconds * 1000)).toBe(code);
  });

  test("pads 6-digit codes with leading zeros", () => {
    const code = generateCode(rfcAccount({ digits: 6 }), 59_000);
    expect(code).toBe("287082");
    expect(code).toHaveLength(6);
  });
});

describe("secondsRemaining", () => {
  test("59s into a 30s period leaves 1s", () => {
    expect(secondsRemaining(30, 59_000)).toBe(1);
  });

  test("at a period boundary the full period remains", () => {
    expect(secondsRemaining(30, 0)).toBe(30);
    expect(secondsRemaining(30, 30_000)).toBe(30);
    expect(secondsRemaining(30, 60_000)).toBe(30);
  });

  test("mid-period", () => {
    expect(secondsRemaining(30, 45_000)).toBe(15);
    expect(secondsRemaining(60, 59_000)).toBe(1);
  });
});

describe("parseOtpauthUri", () => {
  test("reads issuer from the issuer parameter and applies defaults", () => {
    const parsed = parseOtpauthUri(
      `otpauth://totp/GitHub:rence@example.com?secret=${RFC_SECRET}&issuer=GitHub`,
    );
    expect(parsed).toEqual({
      issuer: "GitHub",
      label: "rence@example.com",
      secret: RFC_SECRET,
      algorithm: "SHA1",
      digits: 6,
      period: 30,
    });
  });

  test("falls back to the label prefix before ':' when issuer param is missing", () => {
    const parsed = parseOtpauthUri(
      `otpauth://totp/Example:alice@google.com?secret=${RFC_SECRET}`,
    );
    expect(parsed.issuer).toBe("Example");
    expect(parsed.label).toBe("alice@google.com");
  });

  test("issuer parameter wins over label prefix", () => {
    const parsed = parseOtpauthUri(
      `otpauth://totp/Prefix:alice?secret=${RFC_SECRET}&issuer=Real`,
    );
    expect(parsed.issuer).toBe("Real");
    expect(parsed.label).toBe("alice");
  });

  test("label without issuer gives empty issuer", () => {
    const parsed = parseOtpauthUri(`otpauth://totp/alice@example.com?secret=${RFC_SECRET}`);
    expect(parsed.issuer).toBe("");
    expect(parsed.label).toBe("alice@example.com");
  });

  test("decodes percent-encoded labels and spaces", () => {
    const parsed = parseOtpauthUri(
      `otpauth://totp/My%20Service:alice%20smith?secret=${RFC_SECRET}`,
    );
    expect(parsed.issuer).toBe("My Service");
    expect(parsed.label).toBe("alice smith");
  });

  test("reads explicit algorithm, digits and period", () => {
    const parsed = parseOtpauthUri(
      `otpauth://totp/x?secret=${RFC_SECRET}&algorithm=sha256&digits=8&period=60`,
    );
    expect(parsed.algorithm).toBe("SHA256");
    expect(parsed.digits).toBe(8);
    expect(parsed.period).toBe(60);
  });

  test("normalizes the secret from the URI", () => {
    const parsed = parseOtpauthUri(
      "otpauth://totp/x?secret=gezd%20gnbv%20gy3t%20qojq%20gezd%20gnbv%20gy3t%20qojq",
    );
    expect(parsed.secret).toBe(RFC_SECRET);
  });

  test("rejects hotp with a clear error", () => {
    expect(() =>
      parseOtpauthUri(`otpauth://hotp/x?secret=${RFC_SECRET}&counter=0`),
    ).toThrow(/HOTP/);
  });

  test("rejects non-otpauth URIs", () => {
    expect(() => parseOtpauthUri("https://example.com")).toThrow(/otpauth/);
    expect(() => parseOtpauthUri("not a uri at all")).toThrow(/otpauth/);
  });

  test("rejects a missing secret", () => {
    expect(() => parseOtpauthUri("otpauth://totp/GitHub:alice?issuer=GitHub")).toThrow(
      /secret/,
    );
  });

  test("rejects unsupported algorithm, digits and period", () => {
    expect(() =>
      parseOtpauthUri(`otpauth://totp/x?secret=${RFC_SECRET}&algorithm=MD5`),
    ).toThrow(/algorithm/);
    expect(() =>
      parseOtpauthUri(`otpauth://totp/x?secret=${RFC_SECRET}&digits=5`),
    ).toThrow(/digit/);
    expect(() =>
      parseOtpauthUri(`otpauth://totp/x?secret=${RFC_SECRET}&period=0`),
    ).toThrow(/period/);
  });

  test.each(["algorithm", "digits", "period"])(
    "%s error never echoes URI values that could be a secret",
    (param) => {
      const uri = `otpauth://totp/x?secret=${RFC_SECRET}&${param}=${RFC_SECRET}`;
      let message = "";
      try {
        parseOtpauthUri(uri);
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toBeTruthy();
      expect(message).not.toContain(RFC_SECRET);
      expect(message).not.toContain("otpauth");
    },
  );

  test("malformed percent-encoding gives a friendly error without URI or secret", () => {
    const uri = `otpauth://totp/100%:alice?secret=${RFC_SECRET}`;
    let message = "";
    try {
      parseOtpauthUri(uri);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toBe("This QR code contains invalid character encoding.");
    expect(message).not.toContain(RFC_SECRET);
    expect(message).not.toContain("otpauth");
    expect(() =>
      parseOtpauthUri(`otpauth://totp/alice?secret=${RFC_SECRET}&issuer=%ZZ`),
    ).toThrow("This QR code contains invalid character encoding.");
  });

  test("empty or whitespace-only issuer param falls back to the label prefix", () => {
    const empty = parseOtpauthUri(
      `otpauth://totp/Example:alice?secret=${RFC_SECRET}&issuer=`,
    );
    expect(empty.issuer).toBe("Example");
    const spaces = parseOtpauthUri(
      `otpauth://totp/Example:alice?secret=${RFC_SECRET}&issuer=%20%20`,
    );
    expect(spaces.issuer).toBe("Example");
  });

  test("scheme and type are case-insensitive, values keep their case", () => {
    const parsed = parseOtpauthUri(
      `OTPAUTH://TOTP/GitHub:Alice@Example.com?secret=${RFC_SECRET}`,
    );
    expect(parsed.issuer).toBe("GitHub");
    expect(parsed.label).toBe("Alice@Example.com");
    expect(() =>
      parseOtpauthUri(`OTPAUTH://HOTP/x?secret=${RFC_SECRET}&counter=0`),
    ).toThrow(/HOTP/);
    const mixed = parseOtpauthUri(
      `OtpAuth://Totp/Example:alice?secret=${RFC_SECRET}&issuer=AcMe`,
    );
    expect(mixed.issuer).toBe("AcMe");
  });
});

describe("normalizeSecret", () => {
  test("accepts lowercase with spaces and dashes", () => {
    expect(normalizeSecret("gezd gnbv-gy3t qojq gezd gnbv gy3t qojq")).toBe(RFC_SECRET);
  });

  test("strips trailing = padding", () => {
    expect(normalizeSecret("JBSWY3DPEHPK3PXPJBSW====")).toBe("JBSWY3DPEHPK3PXPJBSW");
  });

  test("rejects invalid Base32 characters", () => {
    expect(() => normalizeSecret("JBSWY3DPEHPK3PX1")).toThrow(/Base32/); // 1 not in alphabet
    expect(() => normalizeSecret("JBSWY3DPEHPK3PX8")).toThrow(/Base32/); // 8 not in alphabet
    expect(() => normalizeSecret("JBSWY3DPEHPK3PX!")).toThrow(/Base32/);
    expect(() => normalizeSecret("")).toThrow(/Base32/);
  });

  test("rejects secrets shorter than 16 characters", () => {
    expect(() => normalizeSecret("JBSWY3DPEHPK")).toThrow(/short/);
  });
});