import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Modal } from '../components/Modal';

describe('E1.F1 — Shared Modal component', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  it('1-2. renders role=dialog with aria-modal, accessible name, and moves initial focus inside', () => {
    render(
      <Modal title="Confirm Action" onClose={vi.fn()} busy={false}>
        <button type="button">First Button</button>
        <button type="button">Second Button</button>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Confirm Action' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: /close dialog/i }),
    );
  });

  it('2b. focuses the dialog itself when no enabled focusable element exists', () => {
    render(
      <Modal title="Read Only Notice" onClose={vi.fn()} busy={true}>
        <p>Please wait...</p>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Read Only Notice' });
    expect(document.activeElement).toBe(dialog);
  });

  it('3-5. traps Tab and Shift+Tab focus inside dialog so focus never escapes to page behind it', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <button type="button">Background Button</button>
        <Modal title="Focus Trap" onClose={vi.fn()} busy={false}>
          <input aria-label="First field" />
          <button type="button">Last Action</button>
        </Modal>
      </div>,
    );

    const closeBtn = screen.getByRole('button', { name: /close dialog/i });
    const input = screen.getByLabelText('First field');
    const lastBtn = screen.getByRole('button', { name: 'Last Action' });
    const bgBtn = screen.getByRole('button', { name: 'Background Button' });

    expect(document.activeElement).toBe(closeBtn);

    await user.tab();
    expect(document.activeElement).toBe(input);

    await user.tab();
    expect(document.activeElement).toBe(lastBtn);

    // Tab from last wraps to first inside dialog (never escapes to Background Button)
    await user.tab();
    expect(document.activeElement).toBe(closeBtn);
    expect(document.activeElement).not.toBe(bgBtn);

    // Shift+Tab from first wraps to last inside dialog
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(lastBtn);
    expect(document.activeElement).not.toBe(bgBtn);
  });

  it('6-7. closes on Escape when idle and ignores Escape while busy', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { rerender } = render(
      <Modal title="Busy Test" onClose={onClose} busy={true}>
        <button type="button">Action</button>
      </Modal>,
    );

    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <Modal title="Busy Test" onClose={onClose} busy={false}>
        <button type="button">Action</button>
      </Modal>,
    );

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('8-9. closes on backdrop click when idle, ignores clicks inside dialog, and ignores backdrop while busy', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { rerender } = render(
      <Modal title="Backdrop Test" onClose={onClose} busy={true}>
        <p>Dialog content</p>
      </Modal>,
    );

    const backdrop = screen.getByRole('dialog').parentElement!;
    await user.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <Modal title="Backdrop Test" onClose={onClose} busy={false}>
        <p>Dialog content</p>
      </Modal>,
    );

    await user.click(screen.getByText('Dialog content'));
    expect(onClose).not.toHaveBeenCalled();

    await user.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('10-11. restores focus to trigger button after Escape and explicit close button', async () => {
    const user = userEvent.setup();

    function ModalHost() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open Modal
          </button>
          {open ? (
            <Modal title="Host Modal" onClose={() => setOpen(false)} busy={false}>
              <button type="button">Inner Button</button>
            </Modal>
          ) : null}
        </div>
      );
    }

    render(<ModalHost />);
    const trigger = screen.getByRole('button', { name: 'Open Modal' });

    await user.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);

    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: /close dialog/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it('12-13. restores focus on unmount unless trigger became disabled or disconnected', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'External Trigger';
    document.body.appendChild(trigger);
    trigger.focus();

    const { unmount } = render(
      <Modal title="Unmount Focus" onClose={vi.fn()} busy={false}>
        <button type="button">Inside</button>
      </Modal>,
    );

    expect(document.activeElement).not.toBe(trigger);
    unmount();
    expect(document.activeElement).toBe(trigger);

    // Disabled trigger must NOT receive focus on unmount
    trigger.focus();
    const secondMount = render(
      <Modal title="Disabled Trigger" onClose={vi.fn()} busy={false}>
        <button type="button">Inside</button>
      </Modal>,
    );
    trigger.disabled = true;
    secondMount.unmount();
    expect(document.activeElement).not.toBe(trigger);

    document.body.removeChild(trigger);
  });

  it('14-16. locks body scroll while open, restores previous overflow, and cleans up Escape listener on unmount', () => {
    document.body.style.overflow = 'scroll';
    const onClose = vi.fn();

    const { unmount } = render(
      <Modal title="Scroll Lock" onClose={onClose} busy={false}>
        <button type="button">OK</button>
      </Modal>,
    );

    expect(document.body.style.overflow).toBe('hidden');

    unmount();

    expect(document.body.style.overflow).toBe('scroll');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('17. restores focus to fallbackFocusRef when original trigger is disabled or removed on close', async () => {
    const user = userEvent.setup();

    function FallbackHost() {
      const [open, setOpen] = useState(false);
      const [removeTrigger, setRemoveTrigger] = useState(false);
      const headingRef = useRef<HTMLHeadingElement>(null);

      return (
        <div>
          <h1 ref={headingRef} tabIndex={-1}>
            Page Heading
          </h1>
          {!removeTrigger ? (
            <button type="button" onClick={() => setOpen(true)}>
              Open Dialog
            </button>
          ) : null}
          {open ? (
            <Modal
              title="Fallback Modal"
              onClose={() => setOpen(false)}
              busy={false}
              fallbackFocusRef={headingRef}
            >
              <button
                type="button"
                onClick={() => {
                  setRemoveTrigger(true);
                  setOpen(false);
                }}
              >
                Delete Trigger And Close
              </button>
            </Modal>
          ) : null}
        </div>
      );
    }

    render(<FallbackHost />);
    await user.click(screen.getByRole('button', { name: 'Open Dialog' }));
    await user.click(
      screen.getByRole('button', { name: 'Delete Trigger And Close' }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Page Heading' }),
    );
  });
});
