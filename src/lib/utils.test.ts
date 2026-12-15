import test from "node:test";
import assert from "node:assert/strict";
import { formatThaiOfficialName } from "./utils.ts";

test("formatThaiOfficialName formats standard Thai official names with 2 non-breaking spaces", () => {
  assert.equal(
    formatThaiOfficialName("นางสาวอำพร คงเจริญ"),
    "นางสาวอำพร\u00A0\u00A0คงเจริญ"
  );
  assert.equal(
    formatThaiOfficialName("นายณัฐวุฒิ คำจันทร์"),
    "นายณัฐวุฒิ\u00A0\u00A0คำจันทร์"
  );
  assert.equal(
    formatThaiOfficialName("นางสาวชมพูนุท   บุญอากาศ"),
    "นางสาวชมพูนุท\u00A0\u00A0บุญอากาศ"
  );
});

test("formatThaiOfficialName removes stray space after standard Thai prefix", () => {
  assert.equal(
    formatThaiOfficialName("นางสาว อำพร คงเจริญ"),
    "นางสาวอำพร\u00A0\u00A0คงเจริญ"
  );
  assert.equal(
    formatThaiOfficialName("นาย ณัฐวุฒิ คำจันทร์"),
    "นายณัฐวุฒิ\u00A0\u00A0คำจันทร์"
  );
});

test("formatThaiOfficialName preserves rank prefix space and applies 2 spaces before surname", () => {
  assert.equal(
    formatThaiOfficialName("ว่าที่ร้อยตรี สมชาย ใจดี"),
    "ว่าที่ร้อยตรี สมชาย\u00A0\u00A0ใจดี"
  );
});

test("formatThaiOfficialName handles empty, null, and dotted placeholders safely", () => {
  assert.equal(formatThaiOfficialName(null), "");
  assert.equal(formatThaiOfficialName("", "-"), "-");
  assert.equal(
    formatThaiOfficialName("........................................"),
    "........................................"
  );
});
