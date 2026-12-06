import { describe, expect, it, vi } from 'vitest';
import {
  createCorsOptions,
  isOriginAllowed,
  normalizeOrigin,
  parseAllowedOrigins,
  resolveClientOrigins,
} from '../config/cors';

describe('CORS origin configuration and matching', () => {
  it('normalizes origins by trimming spaces, stripping trailing slashes, and lowercasing', () => {
    expect(normalizeOrigin('  https://Study-Sphere-1-B02B.OnRender.com/  ')).toBe(
      'https://study-sphere-1-b02b.onrender.com',
    );
    expect(normalizeOrigin('http://localhost:5173///')).toBe('http://localhost:5173');
    expect(normalizeOrigin('not-a-url')).toBeNull();
    expect(normalizeOrigin('ftp://example.com')).toBeNull();
  });

  it('parses multiple comma-separated origins and deduplicates normalized entries', () => {
    const origins = parseAllowedOrigins(
      ' https://study-sphere-1-b02b.onrender.com/ , http://localhost:5173 , HTTPS://STUDY-SPHERE-1-B02B.ONRENDER.COM ',
    );

    expect(origins).toEqual([
      'https://study-sphere-1-b02b.onrender.com',
      'http://localhost:5173',
    ]);
  });

  it('matches allowed origins with or without trailing slashes and case-insensitively', () => {
    const allowed = parseAllowedOrigins(
      'https://study-sphere-1-b02b.onrender.com, http://localhost:5173/',
    );

    expect(isOriginAllowed('https://study-sphere-1-b02b.onrender.com', allowed)).toBe(true);
    expect(isOriginAllowed('https://study-sphere-1-b02b.onrender.com/', allowed)).toBe(true);
    expect(isOriginAllowed('HTTPS://Study-Sphere-1-B02B.OnRender.com', allowed)).toBe(true);
    expect(isOriginAllowed('http://localhost:5173', allowed)).toBe(true);
    expect(isOriginAllowed('http://localhost:5173/', allowed)).toBe(true);
    expect(isOriginAllowed(undefined, allowed)).toBe(true);
  });

  it('rejects unknown or subdomain-spoofed origins', () => {
    const allowed = parseAllowedOrigins('https://study-sphere-1-b02b.onrender.com');

    expect(isOriginAllowed('https://evil.example.com', allowed)).toBe(false);
    expect(isOriginAllowed('https://study-sphere-1-b02b.onrender.com.evil.com', allowed)).toBe(
      false,
    );
    expect(isOriginAllowed('http://study-sphere-1-b02b.onrender.com', allowed)).toBe(false);
  });

  it('requires CLIENT_URL in production and falls back to localhost only outside production', () => {
    expect(() => resolveClientOrigins(undefined, 'production')).toThrow(
      /CLIENT_URL is required in production/i,
    );
    expect(() => resolveClientOrigins('   ', 'production')).toThrow(
      /CLIENT_URL is required in production/i,
    );
    expect(resolveClientOrigins(undefined, 'development')).toEqual(['http://localhost:5173']);
  });

  it('logs a warning for blocked origins and invokes callback(null, false) instead of throwing', () => {
    const warn = vi.fn();
    const options = createCorsOptions(['https://study-sphere-1-b02b.onrender.com'], warn);
    const originCheck = options.origin;

    expect(typeof originCheck).toBe('function');
    if (typeof originCheck !== 'function') return;

    const allowedCb = vi.fn();
    originCheck('https://study-sphere-1-b02b.onrender.com/', allowedCb);
    expect(allowedCb).toHaveBeenCalledWith(null, true);
    expect(warn).not.toHaveBeenCalled();

    const blockedCb = vi.fn();
    originCheck('https://unknown-origin.example.com', blockedCb);
    expect(blockedCb).toHaveBeenCalledWith(null, false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('https://unknown-origin.example.com');
    expect(warn.mock.calls[0]?.[0]).toContain('https://study-sphere-1-b02b.onrender.com');
  });
});
