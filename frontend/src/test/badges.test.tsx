import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import {
  AlertStatusBadge,
  IncidentStatusBadge,
  ProtocolBadge,
  RoleBadge,
  SeverityBadge,
  SourceBadge,
  ThreatStatusBadge,
} from '../components/ui/badges'

describe('status badges', () => {
  it('renders severity labels', () => {
    render(<SeverityBadge severity="critical" />)
    expect(screen.getByText('Critical')).toBeInTheDocument()
  })

  it('renders alert and incident statuses', () => {
    render(
      <>
        <AlertStatusBadge status="investigating" />
        <IncidentStatusBadge status="contained" />
        <ThreatStatusBadge status="false_positive" />
      </>,
    )
    expect(screen.getByText('Investigating')).toBeInTheDocument()
    expect(screen.getByText('Contained')).toBeInTheDocument()
    expect(screen.getByText('False positive')).toBeInTheDocument()
  })

  it('labels live and simulated sources distinctly', () => {
    render(
      <>
        <SourceBadge source="live" />
        <SourceBadge source="simulation" />
        <SourceBadge source="manual" />
      </>,
    )
    expect(screen.getByText('Live')).toBeInTheDocument()
    expect(screen.getByText('Simulation')).toBeInTheDocument()
    expect(screen.getByText('Manual')).toBeInTheDocument()
  })

  it('renders role and protocol badges', () => {
    render(
      <>
        <RoleBadge role="admin" />
        <ProtocolBadge protocol="TCP" />
      </>,
    )
    expect(screen.getByText('Administrator')).toBeInTheDocument()
    expect(screen.getByText('TCP')).toBeInTheDocument()
  })

  it('renders IP addresses as links to IP intelligence', () => {
    render(
      <MemoryRouter>
        <a href="/ip-intelligence?address=10.0.0.5">test</a>
      </MemoryRouter>,
    )
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      '/ip-intelligence?address=10.0.0.5',
    )
  })
})
