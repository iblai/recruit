"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InfoTip } from "@/components/crm/info-tip";
import { OwnerSelect } from "@/components/crm/owner-select";
import { SimpleSelect } from "@/components/crm/simple-select";
import {
  ADDRESS_KEYS,
  SCHOOL_TYPES,
  withAddressLine,
  type AddressKey,
} from "@/components/crm/organizations/school-type";
import { changedFrom, useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import { useCreateOrganizationMutation } from "@/lib/crm/api";
import { isTaken, toastApiError } from "@/lib/crm/errors";
import type { Address } from "@/lib/crm/types";

const NO_ADDRESS: Record<AddressKey, string> = {
  street: "",
  city: "",
  state: "",
  postal_code: "",
  country: "",
};

/** New school (sch-07 to sch-09): a name no other school holds, its type, address and counselor. */
export function OrganizationDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("schools");
  const tc = useTranslations("common");
  const tm = useTranslations("crm");
  const router = useRouter();
  const { href, userId } = useSession();
  const [create, { isLoading }] = useCreateOrganizationMutation();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState("");
  const [address, setAddress] = useState(NO_ADDRESS);
  const [owner, setOwner] = useState<number | null>(userId);
  const [taken, setTaken] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setType("");
    setAddress(NO_ADDRESS);
    setOwner(userId);
    setTaken(false);
  }, [open, userId]);
  useHoldsEdits(
    open &&
      changedFrom(
        { name: "", type: "", address: NO_ADDRESS, owner: userId },
        { name, type, address, owner },
      ),
  );

  const submit = async () => {
    if (!name.trim() || isLoading) return;
    const lines = ADDRESS_KEYS.reduce<Address>(
      (next, key) => withAddressLine(next, key, address[key]),
      {},
    );
    try {
      const school = await create({
        name: name.trim(),
        address: lines,
        owner,
        metadata: type ? { school_type: type } : {},
      }).unwrap();
      toast.success(t("added", { name: school.name }));
      onOpenChange(false);
      router.push(href(`/schools/${school.id}`));
    } catch (err) {
      if (isTaken(err)) setTaken(true);
      else toastApiError(err, t("createFailed"));
    }
  };

  const line = (key: AddressKey) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`school-${key}`}>{t(`address.${key}`)}</Label>
      <Input
        id={`school-${key}`}
        value={address[key]}
        onChange={(e) => setAddress((a) => ({ ...a, [key]: e.target.value }))}
        placeholder={t(`examples.${key}`)}
        className="h-8 text-sm"
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md" initialFocus={nameRef}>
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{t("new")}</DialogTitle>
          <DialogDescription>{t("dialog.description")}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-3 px-4 pb-4">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,11rem)]">
              <div className="grid gap-1.5">
                <div className="flex items-center gap-1">
                  <Label htmlFor="school-name">{t("dialog.name")}</Label>
                  <span className="text-destructive text-sm" aria-hidden>
                    *
                  </span>
                </div>
                <Input
                  id="school-name"
                  ref={nameRef}
                  value={name}
                  maxLength={255}
                  required
                  onChange={(e) => {
                    setName(e.target.value);
                    setTaken(false);
                  }}
                  placeholder={t("examples.name")}
                  className="h-8 text-sm"
                  aria-invalid={taken}
                  aria-describedby={taken ? "school-name-taken" : undefined}
                />
                {taken ? (
                  <p id="school-name-taken" className="text-destructive text-xs">
                    {tm("taken")}
                  </p>
                ) : null}
              </div>
              <div className="grid content-start gap-1.5">
                <div className="flex items-center gap-1">
                  <Label htmlFor="school-type">{t("type")}</Label>
                  <InfoTip label={t("typeAbout")}>{t("typeHint")}</InfoTip>
                </div>
                <SimpleSelect
                  id="school-type"
                  value={type}
                  onChange={setType}
                  options={SCHOOL_TYPES.map((value) => ({ value, label: t(`types.${value}`) }))}
                  emptyLabel={t("notSet")}
                  size="sm"
                />
              </div>
            </div>
            {line("street")}
            <div className="grid gap-3 sm:grid-cols-2">
              {line("city")}
              {line("state")}
              {line("postal_code")}
              {line("country")}
            </div>
            <div className="grid gap-1.5">
              <div className="flex items-center gap-1">
                <Label htmlFor="school-owner">{t("counselor")}</Label>
                <InfoTip label={t("counselorAbout")}>{t("counselorHint")}</InfoTip>
              </div>
              <OwnerSelect id="school-owner" value={owner} onChange={setOwner} />
            </div>
          </div>
          <DialogFooter className="mx-0 mb-0 rounded-b-xl">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              {tc("cancel")}
            </Button>
            <Button
              type="submit"
              className="ibl-button-primary"
              disabled={!name.trim() || isLoading}
            >
              {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
              {t("dialog.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
