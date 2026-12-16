import { icon } from './icons';

export const Ico = ({ n, className = 'ico' }: { n: string; className?: string }) => <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon(n) }} />;
