import { createHash, createHmac } from 'node:crypto';

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}
function hmac(key, value, encoding) {
  return createHmac('sha256', key).update(value).digest(encoding);
}
function awsEncode(value) {
  return encodeURIComponent(String(value)).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}
function signingKey(secret, date, region) {
  const dateKey = hmac(`AWS4${secret}`, date);
  const regionKey = hmac(dateKey, region);
  const serviceKey = hmac(regionKey, 's3');
  return hmac(serviceKey, 'aws4_request');
}

export function tigrisConfig() {
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID || '';
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || '';
  const endpoint = process.env.AWS_ENDPOINT_URL_S3 || process.env.AWS_ENDPOINT_URL || 'https://t3.storage.dev';
  const bucket = process.env.TIGRIS_BUCKET || process.env.BUCKET_NAME || 'aura-cloud-files';
  const region = process.env.AWS_REGION || 'auto';
  if (!accessKeyId || !secretAccessKey || !bucket) throw new Error('Tigris belum dikonfigurasi lengkap di Vercel. Periksa Access Key, Secret Key, dan bucket.');
  const endpointUrl = new URL(endpoint);
  if (endpointUrl.protocol !== 'https:' || endpointUrl.pathname !== '/' || endpointUrl.search || endpointUrl.hash) throw new Error('Tigris endpoint harus berupa URL HTTPS dasar tanpa path atau query.');
  const host = endpointUrl.hostname.startsWith(`${bucket}.`) ? endpointUrl.hostname : `${bucket}.${endpointUrl.hostname}`;
  return { accessKeyId, secretAccessKey, bucket, region, host };
}

export function createTigrisPresignedUrl(method, objectKey, expiresIn = 900) {
  const { accessKeyId, secretAccessKey, region, host } = tigrisConfig();
  const safeKey = String(objectKey || '').split('/').map((part) => awsEncode(part)).join('/');
  if (!safeKey || safeKey.startsWith('/') || safeKey.split('/').some((part) => !part || part === '.' || part === '..')) throw new Error('Object key tidak valid.');
  const normalizedMethod = String(method || '').toUpperCase();
  if (!['GET', 'PUT', 'DELETE', 'HEAD'].includes(normalizedMethod)) throw new Error('Operasi Tigris tidak diizinkan.');
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const date = amzDate.slice(0, 8);
  const scope = `${date}/${region}/s3/aws4_request`;
  const params = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${accessKeyId}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(Math.max(60, Math.min(3600, Number(expiresIn) || 900))),
    'X-Amz-SignedHeaders': 'host'
  };
  const encodedParams = Object.entries(params).map(([key, value]) => [awsEncode(key), awsEncode(value)]).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const canonicalQuery = encodedParams.map(([key, value]) => `${key}=${value}`).join('&');
  const canonicalUri = `/${safeKey}`;
  const canonicalRequest = `${normalizedMethod}\n${canonicalUri}\n${canonicalQuery}\nhost:${host}\n\nhost\nUNSIGNED-PAYLOAD`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${sha256(canonicalRequest)}`;
  const signature = hmac(signingKey(secretAccessKey, date, region), stringToSign, 'hex');
  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export async function deleteTigrisObject(objectKey) {
  const url = createTigrisPresignedUrl('DELETE', objectKey, 300);
  const response = await fetch(url, { method: 'DELETE' });
  if (response.status === 404 || response.status === 204) return true;
  if (!response.ok) throw new Error(`Tigris gagal menghapus objek (${response.status}).`);
  return true;
}
