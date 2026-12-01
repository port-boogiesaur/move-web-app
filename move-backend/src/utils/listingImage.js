const MAX_IMAGE_LENGTH = 1_000_000;
const SAMPLE_IMAGE_PATTERN = /^move-sample:(pickleball|basketball|badminton|padel|tennis)$/;
const JPEG_DATA_PATTERN = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/;

function validateListingImage(value) {
  if (value === undefined) return { valid: true, value: undefined };
  if (value === null || value === "") return { valid: true, value: null };
  if (typeof value !== "string" || value.length > MAX_IMAGE_LENGTH) {
    return { valid: false };
  }
  if (SAMPLE_IMAGE_PATTERN.test(value)) return { valid: true, value };

  const match = value.match(JPEG_DATA_PATTERN);
  if (!match) return { valid: false };
  const bytes = Buffer.from(match[1], "base64");
  if (
    bytes.length < 4 ||
    bytes[0] !== 0xff ||
    bytes[1] !== 0xd8 ||
    bytes[2] !== 0xff ||
    bytes[bytes.length - 2] !== 0xff ||
    bytes[bytes.length - 1] !== 0xd9 ||
    bytes.toString("base64") !== match[1]
  ) {
    return { valid: false };
  }
  return { valid: true, value };
}

module.exports = { validateListingImage };
