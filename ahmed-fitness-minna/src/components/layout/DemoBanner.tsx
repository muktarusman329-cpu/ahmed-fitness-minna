import { InfoIcon } from "@/components/ui/Icons";

export function DemoBanner({ notice }: { notice: string }) {
  return (
    <div className="demo-banner" role="note">
      <div className="container demo-banner__inner">
        <InfoIcon size={16} aria-hidden="true" />
        <p>{notice}</p>
      </div>
    </div>
  );
}
