import React, { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { faUser } from "@fortawesome/free-solid-svg-icons";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import AdminCard from "../ui/AdminCard";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "../ui/form";
import { useAuth } from "@/contexts/AuthContext";
import usersService from "@/services/users.service";
import { nameField } from "@/lib/validation";
import { errorMessage } from "@/lib/api";
import { ROLE_LABELS } from "@/types/user.types";

const schema = z.object({ name: nameField });
type Values = z.infer<typeof schema>;

const ProfileSettings: React.FC = () => {
  const { user, setUser } = useAuth();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: user?.name ?? "" } });

  useEffect(() => {
    if (user) form.reset({ name: user.name });
  }, [user, form]);

  const onSubmit = async (values: Values) => {
    try {
      const updated = await usersService.updateMe(values);
      setUser(updated);
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(errorMessage(err, "Could not update your profile."));
    }
  };

  if (!user) return null;

  return (
    <AdminCard title="Profile" icon={faUser}>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Full name</FormLabel>
                <FormControl>
                  <Input autoComplete="name" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="space-y-2">
            <Label htmlFor="profile-email">Email address</Label>
            <Input id="profile-email" type="email" value={user.email} readOnly disabled />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-role">Role</Label>
            <Input id="profile-role" value={ROLE_LABELS[user.role]} readOnly disabled />
            <p className="text-xs text-muted-foreground">An administrator manages your email and role.</p>
          </div>
          <Button type="submit" className="w-full" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save changes
          </Button>
        </form>
      </Form>
    </AdminCard>
  );
};

export default ProfileSettings;
