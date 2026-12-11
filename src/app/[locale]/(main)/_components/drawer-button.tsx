"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { TrackedContactLink } from "@/components/tracked-contact-link";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Link } from "@/i18n/routing";
import { privateToursEnabled, privateTourLabels } from "@/lib/private-tours";
import {
  SignedIn,
  SignedOut,
  SignInButton,
  SignOutButton,
  SignUpButton,
  useClerk,
  useUser,
} from "@clerk/nextjs";
import {
  LogOut,
  Menu,
  MessageCircle,
  Phone,
  Send,
  User,
  X,
} from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import LanguageToggle from "./language-toggle";

import { CountryDestinationLinks, countryMenuLabel, type CountryDestinationGroup } from "./country-destination-links";

export const DrawerButton = ({ groups, showPrivateTours }: {
  groups: CountryDestinationGroup[];
  showPrivateTours: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const { openUserProfile } = useClerk();
  const { user } = useUser();

  const t = useTranslations("General.header");
  const footerT = useTranslations("General.footer");
  const locale = useLocale();
  const labels = privateTourLabels(locale);
  const closeMenuLabel = ({ ru: "Закрыть меню", tr: "Menüyü kapat", de: "Menü schließen" } as Record<string, string>)[locale] ?? "Close menu";

  const isAdmin = !!user?.publicMetadata?.isAdmin;
  const closeDrawer = () => setOpen(false);

  return (
    <Drawer open={open} onOpenChange={setOpen} direction="right">
      <DrawerTrigger asChild>
        <Button className="md:hidden" variant="outline" size="icon">
          <Menu />
        </Button>
      </DrawerTrigger>

      <DrawerContent className="w-80 max-w-[calc(100vw-1rem)]">
        <DrawerHeader className="border-b px-4 py-3">
          <DrawerTitle className="flex items-center justify-between gap-3">
            <Link
              href="/"
              onClick={closeDrawer}
              className="flex min-w-0 items-center"
            >
              <Image
                className="h-auto w-44"
                src="/logo.svg"
                alt="Karim Tour"
                width={176}
                height={38}
                priority
              />
            </Link>

            <div className="flex shrink-0 items-center gap-2">
              <LanguageToggle />
              <Button
                variant="outline"
                size="icon"
                onClick={closeDrawer}
                aria-label={closeMenuLabel}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </DrawerTitle>
          <DrawerDescription className="sr-only">
            {t("sidenavDescription")}
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-3">
          <nav className="grid gap-1 border-b py-3">
            <Link href="/destinations" onClick={closeDrawer} className="py-2">{labels.excursions}</Link>
            <Accordion type="single" collapsible>
              <AccordionItem value="countries" className="border-none">
                <AccordionTrigger className="py-2 text-base font-semibold hover:no-underline">
                  {countryMenuLabel(locale)}
                </AccordionTrigger>
                <AccordionContent className="pb-2">
                  <CountryDestinationLinks groups={groups} onNavigate={closeDrawer} />
                </AccordionContent>
              </AccordionItem>
            </Accordion>
            {showPrivateTours && <Link href="/private-tours" onClick={closeDrawer} className="py-2">{labels.privateTours}</Link>}
            {!privateToursEnabled && (
              <>
                <Link href="/trips" onClick={closeDrawer} className="py-2">{t("trip")}</Link>
                <Link href="/blog" onClick={closeDrawer} className="py-2">{t("blog")}</Link>
              </>
            )}
          </nav>
          <div className="grid gap-2 border-b py-3">
            {isAdmin && (
              <Link onClick={closeDrawer} href="/dashboard">
                <Button className="w-full">{t("dashboard")}</Button>
              </Link>
            )}
            <SignedIn>
              <Link onClick={closeDrawer} href="/bookings">
                <Button className="w-full">{t("bookings")}</Button>
              </Link>
            </SignedIn>
            <SignedOut>
              <SignInButton mode="redirect">
                <Button
                  id="sign-in-button-2"
                  className="w-full"
                  variant="outline"
                >
                  {t("signIn")}
                </Button>
              </SignInButton>
              <SignUpButton>
                <Button id="sign-up-button-2" className="w-full">
                  {t("signUp")}
                </Button>
              </SignUpButton>
            </SignedOut>
            <SignedIn>
              <Button
                onClick={() => {
                  closeDrawer();
                  openUserProfile();
                }}
              >
                <User /> {t("openProfile")}
              </Button>
              <SignOutButton>
                <Button onClick={closeDrawer} variant="outline">
                  <LogOut />
                  {t("signOut")}
                </Button>
              </SignOutButton>
            </SignedIn>
          </div>

          <section className="grid gap-2 border-b py-4">
            <h3 className="px-3 text-sm font-semibold text-muted-foreground">
              {footerT("contactUs")}
            </h3>
            <TrackedContactLink
              channel="whatsapp"
              ctaLocation="drawer"
              href={
                locale === "en" || locale === "de"
                  ? "https://wa.me/905352699881"
                  : "https://wa.me/79645056936"
              }
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-muted hover:text-primary"
            >
              <MessageCircle className="h-4 w-4 text-green-600" />
              WhatsApp
            </TrackedContactLink>
            <TrackedContactLink
              channel="telegram"
              ctaLocation="drawer"
              href={
                locale === "en" || locale === "de"
                  ? "https://t.me/karimtouren"
                  : "https://t.me/karimtor_kiwitravel"
              }
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-muted hover:text-primary"
            >
              <Send className="h-4 w-4 text-sky-500" />
              Telegram
            </TrackedContactLink>
            <a
              href="tel:+79645056936"
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-muted hover:text-primary"
            >
              <Phone className="h-4 w-4 text-primary" />
              +79645056936
            </a>
          </section>

          <nav className="grid gap-1 py-3">
            <Link
              href="/faqs"
              onClick={closeDrawer}
              className="rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-muted hover:text-primary"
            >
              {footerT("supportLinks.faqs")}
            </Link>
            <Link
              href="/privacy"
              onClick={closeDrawer}
              className="rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-muted hover:text-primary"
            >
              {footerT("supportLinks.privacyPolicy")}
            </Link>
            <Link
              href="/terms"
              onClick={closeDrawer}
              className="rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-muted hover:text-primary"
            >
              {footerT("supportLinks.termsOfService")}
            </Link>
          </nav>
        </div>
      </DrawerContent>
    </Drawer>
  );
};

export default DrawerButton;
