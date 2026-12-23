import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { AuthProvider } from '../../src/hooks/useAuth';
import { LandingPage } from '../../src/pages/public/LandingPage';
import { RoleLoginPage } from '../../src/pages/public/RoleLoginPage';
import { ErrorBoundary } from '../../src/components/ErrorBoundary';

function collectFiles(target: string): string[] {
  if (!fs.existsSync(target)) return [];
  if (fs.statSync(target).isFile()) return [target];
  return fs.readdirSync(target, { withFileTypes: true }).flatMap((entry) =>
    collectFiles(path.join(target, entry.name))
  );
}

describe('UI & Security Static Guarantees', () => {
  it('renders LandingPage with a single unified portal directory (zero duplicate cards)', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();
    expect(screen.getByTestId('landing-token-input')).toBeInTheDocument();
    expect(screen.getByTestId('portal-link-hospitality')).toHaveAttribute('href', '/hospitality/login');
    expect(screen.getByTestId('portal-link-food')).toHaveAttribute('href', '/food/login');
    expect(screen.getByTestId('portal-link-attendance')).toHaveAttribute('href', '/attendance/login');
    expect(screen.getByTestId('portal-link-gamification')).toHaveAttribute('href', '/gamification/login');
    expect(screen.getByTestId('portal-link-admin')).toHaveAttribute('href', '/admin/login');
    expect(screen.getAllByTestId(/^portal-link-/)).toHaveLength(5);
    expect(screen.getAllByTestId(/^quick-demo-/)).toHaveLength(5);
    expect(screen.queryByTestId('login-license-notice')).not.toBeInTheDocument();
  });

  it('renders MIT license and hyperlinked copyright ONLY on RoleLoginPage', () => {
    render(
      <AuthProvider>
        <MemoryRouter>
          <RoleLoginPage scope="admin" />
        </MemoryRouter>
      </AuthProvider>
    );
    const notice = screen.getByTestId('login-license-notice');
    expect(notice).toHaveTextContent('© 2026 Deekshith Vodela • MIT License');
    const link = screen.getByTestId('login-copyright-link');
    expect(link).toHaveAttribute('href', 'https://www.linkedin.com/in/deekshithvodela/');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('ErrorBoundary renders children safely when no error occurs', () => {
    render(
      <ErrorBoundary>
        <div data-testid="safe-child">OK</div>
      </ErrorBoundary>
    );
    expect(screen.getByTestId('safe-child')).toHaveTextContent('OK');
  });

  it('contains zero server secrets in src/ and zero developer machine paths across src/, docs/, tests/, and PROJECT_STATE.md', () => {
    const repoRoot = path.resolve(__dirname, '../..');
    const srcFiles = collectFiles(path.join(repoRoot, 'src'));
    const allChecked = [
      ...srcFiles,
      ...collectFiles(path.join(repoRoot, 'docs')),
      ...collectFiles(path.join(repoRoot, 'tests')),
      ...collectFiles(path.join(repoRoot, 'PROJECT_STATE.md')),
    ];
    const srcSet = new Set(srcFiles);
    const pathPattern = /\/home\/[a-z0-9_-]+\/|file:\/\/\/home\/|C:\\Users\\|\/Users\/[a-z0-9_-]+\//i;

    for (const file of allChecked) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `Machine path leak detected in ${file}`).not.toMatch(pathPattern);
      if (srcSet.has(file)) {
        expect(content).not.toContain('SERVICE_ROLE_KEY');
        expect(content).not.toContain('REGISTRATION_DB_URL');
        expect(content).not.toContain('REGISTRATION_API_TOKEN');
      }
    }
  });
});
