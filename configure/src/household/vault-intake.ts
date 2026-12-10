// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
// Public-key intake complements the native E2E vault; the server never receives the private key.
export type IntakeEntry = {service: string; account: string; value: string};
export const intakeServices: Record<string, string> = {
  tmdb: 'TMDB', tvdb: 'TVDB', fanart: 'Fanart.tv', topPoster: 'TOP Posters',
  mdblist: 'MDBList', publicmetadb: 'PublicMetaDB', rpdb: 'RPDB',
  subsource: 'SubSource', subdl: 'SUBDL', community: 'Stremio Community Subtitles',
  opensubtitles: 'OpenSubtitles API key', animeskip: 'AnimeSkip client ID',
};
export type IntakeEnvelope = {v: 1; wrapped: string; iv: string; ciphertext: string};
const encoder = new TextEncoder();
const bytes = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const base64 = (value: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(value)));
export async function fingerprint(publicKey: string) {
  return base64(await crypto.subtle.digest('SHA-256', bytes(publicKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function createRecipient() {
  const keys = await crypto.subtle.generateKey({name: 'RSA-OAEP', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['encrypt', 'decrypt']);
  return {publicKey: base64(await crypto.subtle.exportKey('spki', keys.publicKey)), privateKey: base64(await crypto.subtle.exportKey('pkcs8', keys.privateKey))};
}
export function checkedEntries(input: unknown): IntakeEntry[] {
  if (!Array.isArray(input) || input.length < 1 || input.length > 32) throw new Error('Submit between 1 and 32 keys.');
  const seen = new Set<string>();
  return input.map(entry => {
    if (!entry || typeof entry.service !== 'string' || !Object.prototype.hasOwnProperty.call(intakeServices, entry.service) ||
        typeof entry.account !== 'string' || !entry.account.trim() || entry.account.length > 120 || /[\u0000-\u001f]/.test(entry.account) ||
        typeof entry.value !== 'string' || !entry.value.trim() || entry.value.length > 4096) throw new Error('Each key needs a supported service and service account name.');
    const identity = `${entry.service}:${entry.account.trim()}`;
    if (seen.has(identity)) throw new Error('Duplicate service account.');
    seen.add(identity);
    return {service: entry.service, account: entry.account.trim(), value: entry.value.trim()};
  });
}
export async function sealEntries(publicKey: string, inviteId: string, input: IntakeEntry[]): Promise<IntakeEnvelope> {
  const entries = checkedEntries(input);
  const recipient = await crypto.subtle.importKey('spki', bytes(publicKey), {name: 'RSA-OAEP', hash: 'SHA-256'}, false, ['encrypt']);
  const key = await crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, true, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = encoder.encode(JSON.stringify({inviteId, entries}));
  if (plaintext.length > 24000) throw new Error('Too many keys for one submission.');
  return {v: 1, wrapped: base64(await crypto.subtle.encrypt({name: 'RSA-OAEP'}, recipient, await crypto.subtle.exportKey('raw', key))),
    iv: base64(iv), ciphertext: base64(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: encoder.encode(inviteId)}, key, plaintext))};
}
export async function openEntries(privateKey: string, inviteId: string, envelope: IntakeEnvelope) {
  const recipient = await crypto.subtle.importKey('pkcs8', bytes(privateKey), {name: 'RSA-OAEP', hash: 'SHA-256'}, false, ['decrypt']);
  const raw = await crypto.subtle.decrypt({name: 'RSA-OAEP'}, recipient, bytes(envelope.wrapped));
  const key = await crypto.subtle.importKey('raw', raw, {name: 'AES-GCM'}, false, ['decrypt']);
  const data = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes(envelope.iv), additionalData: encoder.encode(inviteId)}, key, bytes(envelope.ciphertext))));
  if (envelope.v !== 1 || data.inviteId !== inviteId) throw new Error('Submission does not match this invitation.');
  return checkedEntries(data.entries);
}
export async function namedVaultEntries(person: string, inviteId: string, entries: IntakeEntry[], updatedAt: number) {
  return Promise.all(checkedEntries(entries).map(async entry => ({
    id: `household:${await fingerprint(base64(encoder.encode(`${inviteId}:${entry.service}:${entry.account}`)))}`,
    provider: 'other' as const, name: `${person} · ${intakeServices[entry.service]} · ${entry.account}`,
    value: entry.value, updatedAt, group: 'Custom', customProviderName: intakeServices[entry.service],
  })));
}
