import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PriorityBadge, StatusBadge } from '../components/ui/primitives';
import { BeforeAfterSlider } from '../components/ui/BeforeAfterSlider';

describe('CivicSense UI Primitives', () => {
  it('renders accessible priority badge with non-color label and score', () => {
    render(<PriorityBadge level="critical" score={86} showScore />);
    expect(screen.getByText('Critical')).toBeInTheDocument();
    expect(screen.getByText('86')).toBeInTheDocument();
  });

  it('renders status badge labels clearly', () => {
    render(<StatusBadge status="awaiting_verification" />);
    expect(screen.getByText('Awaiting Review')).toBeInTheDocument();
  });

  it('renders accessible before/after repair comparison slider', () => {
    render(<BeforeAfterSlider beforeUrl="/samples/pothole-before.jpg" afterUrl="/samples/pothole-repaired-after.jpg" />);
    const slider = screen.getByRole('slider', { name: /compare before and after/i });
    expect(slider).toBeInTheDocument();
    expect(slider).toHaveValue('50');
  });
});
