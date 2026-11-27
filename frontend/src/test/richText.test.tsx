import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { RichText } from '../components/common/RichText';
describe('Public content rendering', () => {
  it('formats approved text while keeping scripts and event handlers as plain text', () => {
    const { container } = render(<RichText text={'## Tin trường\n**Thông báo**\n<img src=x onerror=alert(1)>\n<script>alert(2)</script>'} />);
    expect(screen.getByRole('heading', { name: 'Tin trường' })).toBeInTheDocument();
    expect(container.querySelector('strong')).toHaveTextContent('Thông báo');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
  });
});
