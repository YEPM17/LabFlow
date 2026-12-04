import { randomInt, randomUUID } from "node:crypto";

const DEVICE_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function newId() {
  return randomUUID();
}

/**
 * Human-typable device code: LF- plus 6 characters from an alphabet that
 * omits 0/O and 1/I to keep phone typing unambiguous.
 */
export function newDeviceCode() {
  let code = "LF-";
  for (let index = 0; index < 6; index += 1) {
    code += DEVICE_CODE_ALPHABET[randomInt(DEVICE_CODE_ALPHABET.length)];
  }
  return code;
}
