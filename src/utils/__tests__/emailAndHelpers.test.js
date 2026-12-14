import { describe, it, expect } from 'vitest';
import {
  escapeHtml,
  sanitizePlainTextName,
  buildPledgeEmailContent,
} from '../../../supabase/functions/send-pledge-certificate/emailTemplate';
import {
  parseNoteDestination,
  formatComponentLabel,
  getStockFreshness,
} from '../../components/dashboard/requester/requesterHelpers';
import { REQUEST_COMPONENTS } from '../bloodCompatibility';

describe('pledge email HTML safety', () => {
  it('escapes HTML tags and quotes to prevent fake link injection', () => {
    const evilName = 'Alice <a href="https://evil.example">Verify Now</a> & Co';
    const safe = escapeHtml(evilName);
    expect(safe).not.toContain('<a ');
    expect(safe).toContain('&lt;a href=&quot;https://evil.example&quot;&gt;Verify Now&lt;/a&gt; &amp; Co');
  });

  it('strips newlines and angle brackets when normalizing donor names', () => {
    const dirty = "Bob\r\n<script>alert(1)</script>   Smith";
    expect(sanitizePlainTextName(dirty)).toBe('Bob scriptalert(1)/script Smith');
    expect(sanitizePlainTextName('')).toBe('Friend');
  });

  it('builds safe email HTML with only the official certificate URL', () => {
    const result = buildPledgeEmailContent({
      recipientName: 'Priya "<a href=http://phish.test>Click</a>',
      certificateNumber: 'LL-PLEDGE-000042-abcd1234',
      appUrl: 'https://life-link-blood.vercel.app/',
    });

    expect(result.certificateUrl).toBe(
      'https://life-link-blood.vercel.app/pledge/certificate/LL-PLEDGE-000042-abcd1234'
    );
    expect(result.html).not.toContain('<a href=http://phish.test>');
    expect(result.html).toContain('Hi Priya &quot;a href=http://phish.testClick/a,');
    expect(result.html).toContain('href="https://life-link-blood.vercel.app/pledge/certificate/LL-PLEDGE-000042-abcd1234"');
  });
});

describe('requester dashboard helpers', () => {
  it('parses BloodBank destination prefix cleanly from request note', () => {
    const parsed = parseNoteDestination('[BloodBank: Sahyadri Hospital | Pune, Maharashtra]\nICU Bed 2 urgent');
    expect(parsed).toEqual({
      destName: 'Sahyadri Hospital',
      destCity: 'Pune',
      destState: 'Maharashtra',
      clinicalNote: 'ICU Bed 2 urgent',
    });
  });

  it('formats Whole Blood and PRBC component labels safely', () => {
    expect(formatComponentLabel(REQUEST_COMPONENTS.WHOLE_BLOOD)).toBe('Whole Blood');
    expect(formatComponentLabel(REQUEST_COMPONENTS.PACKED_RED_CELLS)).toBe('Packed Red Blood Cells (PRBC)');
    expect(formatComponentLabel(undefined)).toBe('Whole Blood');
  });

  it('flags stock older than 7 days as stale', () => {
    const oldDate = new Date(Date.now() - 10 * 86400 * 1000).toISOString();
    const freshDate = new Date(Date.now() - 1 * 86400 * 1000).toISOString();
    expect(getStockFreshness(oldDate).isStale).toBe(true);
    expect(getStockFreshness(freshDate).isStale).toBe(false);
  });
});
