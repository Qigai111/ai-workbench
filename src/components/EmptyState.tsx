/**
 * 空状态组件 - 当列表或数据为空时显示引导内容
 */

import { ReactNode } from "react";
import { LucideIcon } from "lucide-react";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: {
    label: string;
    href?: string;
    onClick?: () => void;
  };
  children?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action, children }: EmptyStateProps) {
  return (
    <div className="empty-state" role="status">
      {Icon && (
        <div className="empty-state-icon" aria-hidden="true">
          <Icon size={48} />
        </div>
      )}
      <h3 className="empty-state-title">{title}</h3>
      <p className="empty-state-description">{description}</p>
      {action && (
        <div className="empty-state-action">
          {action.href ? (
            <a href={action.href} className="button primary">
              {action.label}
            </a>
          ) : (
            <button type="button" className="button primary" onClick={action.onClick}>
              {action.label}
            </button>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
