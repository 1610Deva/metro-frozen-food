import officialLogo from "../assets/official-logo.svg";

export default function BrandLogo({ className, alt = "Logo Ridwan Frozen" }) {
  return <img src={officialLogo} alt={alt} width={1080} height={1080} className={className} />;
}
