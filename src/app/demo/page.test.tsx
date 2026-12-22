import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import DemoPage from './page';

function row(title: string | RegExp): HTMLElement {
  const el = screen.getByText(title);
  return el.closest('li') as HTMLElement;
}

beforeEach(() => {
  localStorage.clear();
});

describe('Demo page', () => {
  it('renders Slovenian headings and the Vrednost sprejetih ponudb KPI', () => {
    render(<DemoPage />);
    expect(screen.getByRole('heading', { name: 'Slovenski AI CRM za mala podjetja' })).toBeInTheDocument();
    expect(screen.getByText('Vrednost sprejetih ponudb')).toBeInTheDocument();
  });

  it('lead reaches terminal state and never wraps back', () => {
    render(<DemoPage />);
    // demo-4 "Montaža dvigala" starts at QUOTE_SENT → click once → WON
    const li = row('Montaža dvigala');
    const btn = within(li).getByRole('button', { name: 'Ponudba poslana' });
    fireEvent.click(btn);

    const terminal = within(li).getByRole('button', { name: 'Pridobljen' });
    expect(terminal).toBeDisabled();
    fireEvent.click(terminal); // no-op
    expect(within(li).getByRole('button', { name: 'Pridobljen' })).toBeInTheDocument();
  });

  it('quote reaches terminal state and never wraps back', () => {
    render(<DemoPage />);
    // demo-3 "Prenova kuhinje" quote starts at DRAFT → SENT → ACCEPTED
    const li2 = row(/PON-2026-0140/);
    const draft = within(li2).getByRole('button', { name: 'Osnutek' });
    fireEvent.click(draft);
    const sent = within(li2).getByRole('button', { name: 'Poslana' });
    fireEvent.click(sent);

    const accepted = within(li2).getByRole('button', { name: 'Sprejeta' });
    expect(accepted).toBeDisabled();
    fireEvent.click(accepted);
    expect(within(li2).getByRole('button', { name: 'Sprejeta' })).toBeInTheDocument();
  });

  it('reset button returns statuses to defaults', () => {
    render(<DemoPage />);
    const li = row('Montaža dvigala');
    fireEvent.click(within(li).getByRole('button', { name: 'Ponudba poslana' }));
    expect(within(row('Montaža dvigala')).getByRole('button', { name: 'Pridobljen' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ponastavi demo/ }));
    const liAfter = row('Montaža dvigala');
    expect(within(liAfter).getByRole('button', { name: 'Ponudba poslana' })).toBeInTheDocument();
  });
});
