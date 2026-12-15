export type SecretSource = "saved" | "environment" | "none";

const KEY_LENGTH = { min: 20, max: 200 };

export function stripeKeyMode(key: string): "test" | "live" | "off" {
  if (/^(sk|rk)_live_[A-Za-z0-9]+$/.test(key) && key.length >= KEY_LENGTH.min && key.length <= KEY_LENGTH.max) {
    return "live";
  }
  if (/^(sk|rk)_test_[A-Za-z0-9]+$/.test(key) && key.length >= KEY_LENGTH.min && key.length <= KEY_LENGTH.max) {
    return "test";
  }
  return "off";
}

export function acceptableWebhookSecret(value: string): boolean {
  return /^whsec_[A-Za-z0-9]+$/.test(value) && value.length >= 12 && value.length <= KEY_LENGTH.max;
}

export function acceptableResendKey(value: string): boolean {
  return /^re_[A-Za-z0-9_]+$/.test(value) && value.length >= 8 && value.length <= KEY_LENGTH.max;
}

export function acceptableFromAddress(value: string): boolean {
  return value.length < 200 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
}

export function secretTail(value: string): string {
  if (value.length < 16) return "";
  return value.slice(-4);
}
