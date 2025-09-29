import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Building2 } from "lucide-react";
import { useLocation } from "wouter";

const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function AuthPage() {
  const { login, user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [isLogoLoaded, setIsLogoLoaded] = useState(true);
  const [, setLocation] = useLocation();

  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  // Only redirect when user exists and is not in the process of logging in
  useEffect(() => {
    if (user && !isLoading) {
      setLocation("/");
    }
  }, [user, setLocation, isLoading]);

  const handleLogin = useCallback(async (data: LoginForm) => {
    if (isLoading) return;

    setIsLoading(true);
    try {
      await login(data);
      // After successful login, useEffect will handle navigation
    } catch (error) {
      // Error is handled by the mutation
      console.error('Login error:', error);
    } finally {
      setIsLoading(false);
    }
  }, [login, isLoading]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md mb-8">
        {isLogoLoaded ? (
          <img
            src="/uploads/anytime-safety-logo.png"
            alt="Anytime Safety Services"
            className="h-48 w-auto mx-auto object-contain"
            onError={() => setIsLogoLoaded(false)}
          />
        ) : (
          <div className="h-32 w-32 mx-auto flex items-center justify-center bg-muted rounded-lg">
            <Building2 className="h-16 w-16 text-muted-foreground" />
          </div>
        )}
      </div>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl text-center">
            Anytime Safety Services
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleLogin)} className="space-y-4">
              <FormField
                control={form.control}
                name="username"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Username</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        autoComplete="username"
                        disabled={isLoading}
                        placeholder="Enter your username"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="password"
                        autoComplete="current-password"
                        disabled={isLoading}
                        placeholder="Enter your password"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <Button
                type="submit"
                className="w-full"
                disabled={isLoading}
              >
                {isLoading ? "Logging in..." : "Login"}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}