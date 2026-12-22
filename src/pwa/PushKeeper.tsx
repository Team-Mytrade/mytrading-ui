import { useContext, useEffect } from "react";
import { useNavigate } from "react-router";
import { AuthContext } from "../context/AuthContext";
import { keepPush, onPushOpened } from "./push";

/** Phone notifications follow whoever is signed in on this device, and a tapped one opens its page (push.ts). */
export default function PushKeeper() {
  const { user, loading } = useContext(AuthContext);
  const navigate = useNavigate();
  const owner = user ? String(user.userId || user.id || "") || null : null;
  useEffect(() => {
    if (!loading) void keepPush(owner);
  }, [loading, owner]);
  useEffect(() => onPushOpened((path) => navigate(path)), [navigate]);
  return null;
}
