import { useEffect } from 'react';
import { Link } from 'react-router';
import { buttonClass } from '../components/ui/Button';
import { EmptyState } from '../components/ui/Feedback';

export function NotFoundPage() {
  useEffect(() => {
    document.title = 'Page not found – FamilyTree';
  }, []);

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-4">
      <EmptyState
        icon="🧭"
        title="Page not found"
        description="This page does not exist. It may have been moved, or the family may have been deleted."
        action={
          <Link to="/" className={buttonClass('primary')}>
            Back to your families
          </Link>
        }
      />
    </main>
  );
}
