import { describe, expect, it } from 'vitest';
import { classifyInput, normalizeText, prepareInput, MAX_INPUT_BYTES, utf8ByteLength } from '../lib/text';
import { extractIndicators } from '../lib/extract';

describe('input classification', () => {
  it('classifies URL, DOMAIN, IP, MESSAGE and LOG', () => {
    expect(classifyInput('https://jazzcash.com.pk/login')).toBe('URL');
    expect(classifyInput('www.example.com/path?x=1')).toBe('URL');
    expect(classifyInput('jazzcash-verify.xyz/login')).toBe('URL');
    expect(classifyInput('jazzcash.com.pk')).toBe('DOMAIN');
    expect(classifyInput('xn--jazzcash-xyz.com')).toBe('DOMAIN');
    expect(classifyInput('192.168.1.10')).toBe('IP');
    expect(classifyInput('2001:db8::1')).toBe('IP');
    expect(classifyInput('Assalam o Alaikum, kal milte hain?')).toBe('MESSAGE');
    expect(classifyInput('Mubarak ho! Aap ne inam jeeta hai, link kholen')).toBe('MESSAGE');
    expect(classifyInput('آپ کا اکاؤنٹ بند ہو جائے گا، فوری تصدیق کریں')).toBe('MESSAGE');
    expect(classifyInput('2026-12-18T01:22:33Z ERROR auth failed user=ali ip=10.0.0.4')).toBe('LOG');
    expect(classifyInput('Dec 18 01:22:33 host sshd[123]: Failed password for root')).toBe('LOG');
    expect(classifyInput('{"level":"warn","msg":"login failed","ip":"10.0.0.4"}')).toBe('LOG');
    expect(classifyInput('level=warn user=ali src=10.0.0.4 action=blocked')).toBe('LOG');
    expect(classifyInput('GET /account/verify HTTP/1.1 404 host=evil.example')).toBe('LOG');
  });

  it('strips zero-width characters and normalises case-insensitively for matching', () => {
    const raw = 'Jazz\u200BCash\u200D.com.pk';
    expect(normalizeText(raw)).toBe('JazzCash.com.pk');
    expect(classifyInput(normalizeText(raw))).toBe('DOMAIN');
  });

  it('keeps Urdu-script and Roman Urdu text intact', () => {
    const urdu = 'آپ کا اکاؤنٹ بند ہو جائے گا، فوری شناختی کارڈ کی تصدیق کریں';
    expect(normalizeText(urdu)).toBe(urdu);
    const roman = 'Mubarak ho! Apna CNIC verify karein aur OTP bhejein';
    expect(normalizeText(roman)).toBe(roman);
  });

  it('caps input at 8 KB of UTF-8 and reports truncation', () => {
    const long = 'a'.repeat(9000);
    const prepared = prepareInput(long);
    expect(prepared.truncated).toBe(true);
    expect(prepared.inputBytes).toBeLessThanOrEqual(MAX_INPUT_BYTES);
    expect(utf8ByteLength(prepared.text)).toBe(MAX_INPUT_BYTES);

    // Multi-byte Urdu characters must not be split mid-code-point.
    const urdu = 'لاٹری '.repeat(2000);
    const preparedUrdu = prepareInput(urdu);
    expect(preparedUrdu.truncated).toBe(true);
    expect(preparedUrdu.text).not.toContain('\uFFFD');
    expect(utf8ByteLength(preparedUrdu.text)).toBeLessThanOrEqual(MAX_INPUT_BYTES);

    const short = prepareInput('salam');
    expect(short.truncated).toBe(false);
    expect(short.inputBytes).toBe(5);
  });
});

describe('indicator extraction', () => {
  it('extracts URLs, domains, IPs, Pakistani phones and CNICs with exact values', () => {
    const text =
      'Visit HTTPS://JazzCash-Secure.XYZ/login, backup evil.top and 192.168.1.10/admin. Call +92 300 1234567 or 0321-1234567. CNIC 35202-1234567-1.';
    const ex = extractIndicators(text, 'MESSAGE');
    expect(ex.urls.map((u) => u.raw)).toEqual(['HTTPS://JazzCash-Secure.XYZ/login', '192.168.1.10/admin']);
    expect(ex.urls[0]?.host).toBe('jazzcash-secure.xyz');
    expect(ex.urls[0]?.rawHost).toBe('JazzCash-Secure.XYZ');
    expect(ex.domains).toEqual(['jazzcash-secure.xyz', 'evil.top']);
    expect(ex.ips).toEqual([]);
    expect(ex.phones.map((p) => p.normalized)).toEqual(['03001234567', '03211234567']);
    expect(ex.cnics.map((c) => c.normalized)).toEqual(['35202-1234567-1']);
    expect(ex.indicators.map((i) => i.type)).toEqual(['url', 'domain', 'url', 'phone', 'phone', 'cnic']);
  });

  it('does not treat email domains, file names or abbreviations as standalone domains', () => {
    const text = 'Email support@jazzcash.com.pk about receipt.pdf and photo.jpg, e.g. today.';
    const ex = extractIndicators(text, 'MESSAGE');
    expect(ex.domains).toEqual([]);
    expect(ex.urls).toEqual([]);
  });

  it('handles raw IPs, bare host+path links and shorteners', () => {
    const text = 'Check bit.ly/abc123 and jazzcash-verify.xyz/login or 10.0.0.5:8080/x';
    const ex = extractIndicators(text, 'MESSAGE');
    expect(ex.urls.map((u) => u.raw)).toEqual(['bit.ly/abc123', 'jazzcash-verify.xyz/login', '10.0.0.5:8080/x']);
    expect(ex.urls.map((u) => u.isIpHost)).toEqual([false, false, true]);
    expect(ex.domains).toEqual(['bit.ly', 'jazzcash-verify.xyz']);
  });

  it('extracts multiple domains and de-duplicates them in order of appearance', () => {
    const ex = extractIndicators('a.example.com b.example.com a.example.com http://c.example.com/x', 'MESSAGE');
    expect(ex.domains).toEqual(['a.example.com', 'b.example.com', 'c.example.com']);
  });
});
