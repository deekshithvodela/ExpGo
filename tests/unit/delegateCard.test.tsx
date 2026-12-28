import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SubwayCoinShelf, pickCoinEmblem, type SubwayCoinItem } from '../../src/components/SubwayCoinShelf';
import { getCurrentlyHappeningLabel } from '../../src/data/kritiItinerary';
import { parseDelegateCardFields, resolveDelegateCardVariant } from '../../src/utils/delegateCard';

describe('Delegate Collector Card Helpers', () => {
  it('resolves male vs female collector artwork deterministically with explicit overrides', () => {
    expect(resolveDelegateCardVariant({ avatar_style: 'classic', full_name: 'Dr. Ananya Sharma' })).toBe('female');
    expect(resolveDelegateCardVariant({ avatar_style: 'classic', full_name: 'Rohan Verma' })).toBe('male');
    expect(resolveDelegateCardVariant({ avatar_style: 'classic', full_name: 'Vikram Nair' })).toBe('male');
    expect(resolveDelegateCardVariant({ avatar_style: 'female', full_name: 'Rohan Verma' })).toBe('female');
    expect(resolveDelegateCardVariant({ avatar_style: 'male', full_name: 'Dr. Ananya Sharma' })).toBe('male');
  });

  it('parses institution, city, course, and category into collector metadata fields', () => {
    expect(
      parseDelegateCardFields({
        institution: 'Kakatiya Medical College, Warangal',
        public_bio: 'MBBS, 4th Year • UG Delegate',
        registered_events: ['National Medical Quiz'],
      })
    ).toEqual({
      college: 'Kakatiya Medical College',
      city: 'Warangal, Telangana',
      course: 'MBBS, 4th Year',
      category: 'UG Delegate',
    });

    expect(
      parseDelegateCardFields({
        institution: 'Mamata Medical College, Khammam',
        public_bio: '',
        registered_events: [],
      })
    ).toEqual({
      college: 'Mamata Medical College',
      city: 'Khammam',
      course: 'MBBS Delegate',
      category: 'KRITI Delegate',
    });
  });

  it('maps event and stamp titles cleanly to coin emblem kinds', () => {
    expect(pickCoinEmblem('National Medical Quiz')).toBe('trophy');
    expect(pickCoinEmblem('Trauma & Suturing Workshop')).toBe('medical');
    expect(pickCoinEmblem('Kakatiya Explorer', 'map', true)).toBe('arch');
  });
});

describe('SubwayCoinShelf Component', () => {
  const sampleItems: SubwayCoinItem[] = [
    {
      id: 'ev-quiz',
      title: 'National Medical Quiz',
      subtitle: 'Kakatiya Auditorium',
      unlocked: true,
      metal: 'crimson',
      emblem: 'trophy',
      detailMeta: 'Registered • Academic',
      detailDescription: 'Main auditorium finals.',
    },
    {
      id: 'ev-trauma',
      title: 'Trauma Workshop',
      subtitle: 'Skill Center',
      unlocked: true,
      metal: 'gold',
      emblem: 'medical',
      detailMeta: 'Registered • Workshop',
    },
    {
      id: 'ev-ecg',
      title: 'Rapid ECG',
      subtitle: 'LH-1',
      unlocked: false,
      metal: 'locked',
      emblem: 'ecg',
      detailMeta: 'Open Event • Academic',
    },
  ];

  it('renders shelf rows, coin tiers, and interactive detail strip on coin tap', () => {
    render(<SubwayCoinShelf items={sampleItems} testIdPrefix="sample" />);

    expect(screen.getByTestId('sample-shelf-rack')).toBeInTheDocument();
    expect(screen.getAllByTestId('sample-shelf-row').length).toBeGreaterThanOrEqual(1);

    const quizBtn = screen.getByTestId('sample-coin-ev-quiz');
    expect(quizBtn.querySelector('.coin-metal-crimson')).not.toBeNull();
    expect(quizBtn.querySelectorAll('.coin-slice')).toHaveLength(1);

    const ecgBtn = screen.getByTestId('sample-coin-ev-ecg');
    expect(ecgBtn.querySelector('.coin-metal-locked')).not.toBeNull();

    expect(screen.queryByTestId('sample-coin-detail')).not.toBeInTheDocument();
    fireEvent.click(quizBtn);

    const detail = screen.getByTestId('sample-coin-detail');
    expect(detail).toHaveTextContent('National Medical Quiz');
    expect(detail).toHaveTextContent('Registered • Academic');
    expect(detail).toHaveTextContent('Main auditorium finals.');
  });

  it('renders fallback empty message when no items are present', () => {
    render(<SubwayCoinShelf items={[]} emptyMessage="No coins unlocked." testIdPrefix="empty" />);
    expect(screen.getByText('No coins unlocked.')).toBeInTheDocument();
  });

  it('computes live itinerary label with --- idle fallback and overlap count', () => {
    const schedule = [
      { id: 's1', title: 'Inauguration', startIso: '2027-01-08T09:00:00+05:30', endIso: '2027-01-08T10:30:00+05:30' },
      { id: 's2', title: 'ECG Quiz', startIso: '2027-01-08T10:00:00+05:30', endIso: '2027-01-08T11:30:00+05:30' },
    ];
    expect(getCurrentlyHappeningLabel(Date.parse('2027-01-08T08:00:00+05:30'), schedule)).toBe('---');
    expect(getCurrentlyHappeningLabel(Date.parse('2027-01-08T09:30:00+05:30'), schedule)).toBe('Inauguration');
    expect(getCurrentlyHappeningLabel(Date.parse('2027-01-08T10:15:00+05:30'), schedule)).toBe('Inauguration · +1');
    expect(getCurrentlyHappeningLabel(Date.parse('2027-01-08T12:00:00+05:30'), schedule)).toBe('---');
    expect(getCurrentlyHappeningLabel(Date.now())).toBe('---');
  });
});
