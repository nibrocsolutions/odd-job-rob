import type { Metadata } from "next";
import { getShop } from "@/lib/shop";

export const metadata: Metadata = { title: "About" };

export default async function AboutPage() {
  const shop = await getShop();
  const version = shop.updatedAt ? `?v=${encodeURIComponent(shop.updatedAt)}` : "";
  return (
    <div className="wrap">
      <p className="eyebrow">About</p>
      <div className="about-grid">
        <div>
          <h1>Odd Job Rob is Rob Corbin&apos;s shop.</h1>
          <p className="lede">
            It is a <a href="https://nibrocsolutions.com">nibrocsolutions</a> company. The work is ordinary on purpose:
            software when a business needs a site or a small tool, and hands-on jobs around a house when the task is
            limited and clear.
          </p>
          <p>
            Some weeks the job is a website. Some weeks it is a capacitor, a light fixture, a Wi-Fi network that has
            gone unreliable, or a set of frames that should be level. Rob Corbin does the work himself. If it needs a
            license he does not hold, or a crew he does not have, he will say so.
          </p>
          <p>
            Nibroc Solutions is the company behind the shop. The public site for that work is{" "}
            <a href="https://nibrocsolutions.com">nibrocsolutions.com</a>.
          </p>
        </div>
        <figure className="portrait">
          <img src={`/portrait${version}`} alt="Illustrated portrait of Rob Corbin" width={220} height={220} />
          <figcaption>Rob Corbin</figcaption>
        </figure>
      </div>
    </div>
  );
}
