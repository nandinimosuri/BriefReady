import React, { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Modal from '../components/common/Modal'

function ModalHarness({ onExternalClose }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Launch Dialog
      </button>
      <Modal
        open={open}
        onClose={() => {
          setOpen(false)
          onExternalClose?.()
        }}
        title="Confirm Change Order"
        subtitle="Review details before submitting"
      >
        <input type="text" aria-label="Approval note" />
        <button type="button" onClick={() => setOpen(false)}>
          Confirm Action
        </button>
      </Modal>
    </div>
  )
}

describe('Modal WCAG Accessibility & Focus Management', () => {
  it('exposes role="dialog", aria-modal="true", aria-labelledby, aria-describedby, and labeled close button', async () => {
    const user = userEvent.setup()
    render(<ModalHarness />)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /launch dialog/i }))

    const dialog = screen.getByRole('dialog', { name: /confirm change order/i })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    const labelledBy = dialog.getAttribute('aria-labelledby')
    const describedBy = dialog.getAttribute('aria-describedby')
    expect(labelledBy).toBeTruthy()
    expect(describedBy).toBeTruthy()
    expect(document.getElementById(labelledBy)).toHaveTextContent('Confirm Change Order')
    expect(document.getElementById(describedBy)).toHaveTextContent('Review details before submitting')
    expect(screen.getByRole('button', { name: /close modal/i })).toBeInTheDocument()
  })

  it('closes on Escape key and restores focus back to the trigger button', async () => {
    const user = userEvent.setup()
    const onExternalClose = vi.fn()
    render(<ModalHarness onExternalClose={onExternalClose} />)

    const trigger = screen.getByRole('button', { name: /launch dialog/i })
    await user.click(trigger)

    await waitFor(() => {
      const dialog = screen.getByRole('dialog')
      expect(dialog.contains(document.activeElement)).toBe(true)
    })

    await user.keyboard('{Escape}')

    expect(onExternalClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => {
      expect(document.activeElement).toBe(trigger)
    })
  })

  it('closes on backdrop click without firing inside panel click', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <Modal open={true} onClose={onClose} title="Backdrop Test">
        <button type="button">Inside Button</button>
      </Modal>
    )

    await user.click(screen.getByRole('button', { name: /inside button/i }))
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('dialog'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
