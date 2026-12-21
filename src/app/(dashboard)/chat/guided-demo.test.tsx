import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import GuidedDemo, { buildDraft, type InquiryFields } from './guided-demo';

const empty = (): InquiryFields => ({ kaj: null, kje: null, kdaj: null, ime: null, telefon: null });

describe('buildDraft', () => {
  it('builds a Slovenian draft template with collected fields', () => {
    const d = buildDraft({ kaj: 'zamenjava pipe', kje: 'Ljubljana', kdaj: 'čez teden', ime: 'Luka Novak', telefon: '+386 41 234 567' }, 'Vzorčno Podjetje');
    expect(d).toContain('Luka Novak');
    expect(d).toContain('zamenjava pipe');
    expect(d).toContain('Ljubljana');
    expect(d).toContain('čez teden');
    expect(d).toContain('Vzorčno Podjetje');
  });

  it('handles missing fields gracefully', () => {
    const d = buildDraft(empty(), 'Podjetje');
    expect(d).toContain('Podjetje');
    expect(d.length).toBeGreaterThan(0);
  });
});

describe('GuidedDemo wizard', () => {
  it('shows the demo-without-AI badge and the draft template', () => {
    const setFields = vi.fn();
    render(<GuidedDemo fields={empty()} setFields={setFields} companyName="Vzorčno Podjetje" />);
    expect(screen.getAllByText(/Demo brez AI/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Demo brez AI — osnutek ni pošiljen/)).toBeInTheDocument();
    expect(screen.getByText(/Osnutek odgovora/)).toBeInTheDocument();
  });

  it('blocks Naprej on the required first step until something is entered', () => {
    const setFields = vi.fn();
    render(<GuidedDemo fields={empty()} setFields={setFields} companyName="Vzorčno Podjetje" />);
    const nextBtn = screen.getByRole('button', { name: /Naprej/ });
    expect(nextBtn).toBeDisabled();
    const input = screen.getByPlaceholderText(/zamenjava pipe/);
    fireEvent.change(input, { target: { value: 'zamenjava pipe' } });
    expect(screen.getByRole('button', { name: /Naprej/ })).toBeEnabled();
  });

  it('walks through the wizard: kaj → ime → telefon → kje → kdaj, collecting answers', () => {
    let stored: InquiryFields = empty();
    const setFields = vi.fn((next: InquiryFields) => { stored = next; });
    render(<GuidedDemo fields={stored} setFields={setFields} companyName="Vzorčno Podjetje" />);

    // step 1 — kaj
    fireEvent.change(screen.getByPlaceholderText(/zamenjava pipe/), { target: { value: 'zamenjava pipe' } });
    fireEvent.click(screen.getByRole('button', { name: /Naprej/ }));
    expect(stored.kaj).toBe('zamenjava pipe');

    // step 2 — ime
    fireEvent.change(screen.getByPlaceholderText(/Luka Markovič/), { target: { value: 'Luka Novak' } });
    fireEvent.click(screen.getByRole('button', { name: /Naprej/ }));
    expect(stored.ime).toBe('Luka Novak');

    // step 3 — telefon (optional) — skip it
    fireEvent.click(screen.getByRole('button', { name: /Preskoči/ }));
    expect(stored.telefon).toBeNull();

    // step 4 — kje
    fireEvent.change(screen.getByPlaceholderText(/Ljubljana, Trnovec/), { target: { value: 'Trnovec' } });
    fireEvent.click(screen.getByRole('button', { name: /Naprej/ }));
    // setFields called with kje merged
    expect(stored.kje).toBe('Trnovec');

    // step 5 — kdaj
    fireEvent.change(screen.getByPlaceholderText(/čez en teden/), { target: { value: 'čez teden' } });
    fireEvent.click(screen.getByRole('button', { name: /Končaj/ }));
    expect(stored.kdaj).toBe('čez teden');
  });
});
