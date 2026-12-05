/**
 * 骨架屏组件 - 加载状态的视觉占位符
 */

export interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  variant?: "text" | "circular" | "rectangular";
  animation?: "pulse" | "wave" | "none";
  className?: string;
  style?: React.CSSProperties;
}

export function Skeleton({
  width,
  height = "1em",
  variant = "text",
  animation = "pulse",
  className = "",
  style: customStyle,
}: SkeletonProps) {
  const style: React.CSSProperties = {
    width: typeof width === "number" ? `${width}px` : width,
    height: typeof height === "number" ? `${height}px` : height,
    ...customStyle,
  };

  return (
    <span
      className={`skeleton skeleton-${variant} skeleton-${animation} ${className}`}
      style={style}
      aria-hidden="true"
    />
  );
}

/**
 * 资源卡片骨架屏
 */
export function ResourceCardSkeleton() {
  return (
    <article className="resource-card" aria-busy="true" aria-label="正在加载">
      <div className="section-heading">
        <h3><Skeleton width="140px" height="20px" /></h3>
        <Skeleton width="80px" height="16px" />
      </div>
      <div className="resource-windows">
        <div className="plan-row">
          <div className="plan-row-head">
            <span className="plan-label"><Skeleton width="60px" /></span>
            <Skeleton width="50px" />
          </div>
          <div className="plan-bar"><Skeleton variant="rectangular" height="6px" /></div>
          <Skeleton width="100px" height="14px" />
        </div>
        <div className="plan-row">
          <div className="plan-row-head">
            <span className="plan-label"><Skeleton width="60px" /></span>
            <Skeleton width="50px" />
          </div>
          <div className="plan-bar"><Skeleton variant="rectangular" height="6px" /></div>
          <Skeleton width="100px" height="14px" />
        </div>
      </div>
    </article>
  );
}

/**
 * 订阅行骨架屏
 */
export function SubscriptionRowSkeleton() {
  return (
    <div className="subscription-row" aria-busy="true">
      <div className="subscription-head">
        <div>
          <h3><Skeleton width="180px" height="18px" /></h3>
          <Skeleton width="240px" height="14px" />
        </div>
        <Skeleton width="90px" height="32px" variant="rectangular" />
      </div>
    </div>
  );
}

/**
 * 表格行骨架屏
 */
export function TableRowSkeleton({ columns = 4 }: { columns?: number }) {
  return (
    <tr aria-busy="true">
      {Array.from({ length: columns }).map((_, i) => (
        <td key={i}>
          <Skeleton width={i === 0 ? "140px" : "80px"} />
        </td>
      ))}
    </tr>
  );
}

/**
 * 财务卡片骨架屏
 */
export function FinanceCardSkeleton() {
  return (
    <div className="finance-card" aria-busy="true">
      <div className="finance-header">
        <div>
          <h3><Skeleton width="120px" height="18px" /></h3>
          <Skeleton width="200px" height="14px" />
        </div>
        <Skeleton width="100px" height="36px" />
      </div>
      <div className="finance-summary">
        {[1, 2, 3].map((i) => (
          <div key={i}>
            <dt><Skeleton width="80px" /></dt>
            <dd><Skeleton width="100px" height="28px" /></dd>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * 通用列表骨架屏
 */
export function ListSkeleton({ items = 5 }: { items?: number }) {
  return (
    <div aria-busy="true" role="status" aria-label="正在加载">
      {Array.from({ length: items }).map((_, i) => (
        <div key={i} style={{ marginBottom: "16px" }}>
          <Skeleton width="80%" height="20px" />
          <Skeleton width="60%" height="16px" style={{ marginTop: "8px" }} />
        </div>
      ))}
    </div>
  );
}

/**
 * 页面主体骨架屏（用于首页等复杂布局）
 */
export function PageSkeleton() {
  return (
    <div aria-busy="true" role="status" aria-label="正在加载页面">
      <div className="topbar">
        <div>
          <h1><Skeleton width="140px" height="32px" /></h1>
          <Skeleton width="200px" height="16px" />
        </div>
      </div>
      <div className="resource-grid" style={{ marginTop: "24px" }}>
        <ResourceCardSkeleton />
        <ResourceCardSkeleton />
        <ResourceCardSkeleton />
      </div>
    </div>
  );
}
