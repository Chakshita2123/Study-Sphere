import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';

interface ModulePlaceholderPageProps {
  title: string;
  description: string;
  icon: LucideIcon;
}

export function ModulePlaceholderPage({
  title,
  description,
  icon,
}: ModulePlaceholderPageProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <EmptyState
        icon={icon}
        title={`${title} is queued next`}
        description="The AppShell and navigation are live. This module will be implemented in the upcoming build step."
        action={
          <Link to="/profile">
            <Button variant="outline">Review Profile & Targets</Button>
          </Link>
        }
      />
    </div>
  );
}
