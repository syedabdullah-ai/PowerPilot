import {bytesToBase64, base64ToBytes} from "./home-storage.js";
export const MAX_CLOUD_CHARS = 900000;
async function transform(bytes, stream) {
  const input = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(input).arrayBuffer());
}
export async function encodeCloudSnapshot(bytes) {
  let codec="raw", payload=bytes;
  if (typeof CompressionStream !== "undefined") {
    const compressed=await transform(bytes,new CompressionStream("gzip"));
    if (compressed.length < bytes.length) {codec="gzip";payload=compressed;}
  }
  const snapshot=bytesToBase64(payload);
  if (snapshot.length > MAX_CLOUD_CHARS) throw Error("This workspace exceeds the cloud snapshot limit. Reduce large imported history files and try again. Your previous saved data is unchanged.");
  return {snapshot,codec};
}
export async function decodeCloudSnapshot(value) {
  if (!value || typeof value.snapshot!=="string" || value.snapshot.length>MAX_CLOUD_CHARS ||
    !Number.isInteger(value.version) || value.version<1) throw Error("Invalid cloud workspace.");
  if (value.codec==="raw") return base64ToBytes(value.snapshot);
  if (value.codec!=="gzip" || typeof DecompressionStream==="undefined") throw Error("This browser cannot restore the cloud workspace. Try a current Chrome or Edge browser.");
  const compressed=Uint8Array.from(atob(value.snapshot),c=>c.charCodeAt(0));
  const bytes=await transform(compressed,new DecompressionStream("gzip"));
  return base64ToBytes(bytesToBase64(bytes));
}
