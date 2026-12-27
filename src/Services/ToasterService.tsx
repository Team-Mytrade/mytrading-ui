import React, { useState, useEffect } from "react";
import { t } from "../i18n/i18n";
import { withoutFieldName } from "../utils/apiError";
import { createRoot } from "react-dom/client";
import {
  XMarkIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  XCircleIcon,
} from "@heroicons/react/24/solid";

interface ToastOptions {
  message: string;
  description?: string;
  type?: "success" | "error" | "warning" | "info";
  duration?: number;
}

let toastContainer: HTMLDivElement | null = null;

const Toast: React.FC<ToastOptions & { onClose: () => void }> = ({
  message,
  description,
  type = "info",
  duration = 3000,
  onClose,
}) => {
  const [isVisible, setIsVisible] = useState(true);
  const [progress, setProgress] = useState(100);

  const colorConfig = {
    success: {
      bg: "bg-white",
      border: "border-green-500",
      iconBg: "bg-green-100",
      icon: CheckCircleIcon,
      iconColor: "text-green-600",
      titleColor: "text-green-800",
      messageColor: "text-gray-600",
      progressBg: "bg-green-100",
      progressFill: "bg-green-500",
    },
    error: {
      bg: "bg-white",
      border: "border-red-500",
      iconBg: "bg-red-100",
      icon: XCircleIcon,
      iconColor: "text-red-600",
      titleColor: "text-red-800",
      messageColor: "text-gray-600",
      progressBg: "bg-red-100",
      progressFill: "bg-red-500",
    },
    warning: {
      bg: "bg-white",
      border: "border-amber-500",
      iconBg: "bg-amber-100",
      icon: ExclamationTriangleIcon,
      iconColor: "text-amber-600",
      titleColor: "text-amber-800",
      messageColor: "text-gray-600",
      progressBg: "bg-amber-100",
      progressFill: "bg-amber-500",
    },
    info: {
      bg: "bg-white",
      border: "border-blue-500",
      iconBg: "bg-blue-100",
      icon: InformationCircleIcon,
      iconColor: "text-blue-600",
      titleColor: "text-blue-800",
      messageColor: "text-gray-600",
      progressBg: "bg-blue-100",
      progressFill: "bg-blue-500",
    },
  };

  const config = colorConfig[type];
  const Icon = config.icon;

  useEffect(() => {
    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 100 - (elapsed / duration) * 100);
      setProgress(remaining);
      
      if (remaining <= 0) {
        clearInterval(interval);
      }
    }, 16);

    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onClose, 300);
    }, duration);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [duration, onClose]);

  const handleClose = () => {
    setIsVisible(false);
    setTimeout(onClose, 300);
  };

  return (
    <div
      className={`
        pointer-events-auto w-full
        transform transition-all duration-300 ease-out
        ${isVisible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}
      `}
    >
      <div className={`
        relative overflow-hidden rounded-lg shadow-lg border-l-4 ${config.border}
        ${config.bg}
      `}>
        {/* Content */}
        <div className="flex items-start gap-3 p-4 pb-3">
          {/* Icon */}
          <div className={`flex-shrink-0 rounded-lg p-1.5 ${config.iconBg}`}>
            <Icon className={`h-5 w-5 ${config.iconColor}`} />
          </div>

          {/* Text Content */}
          <div className="flex-1 min-w-0">
            <h4 className={`text-sm font-semibold ${config.titleColor} mb-0.5`}>
              {t(message)}
            </h4>
            {description && (
              <p className={`whitespace-pre-line text-sm ${config.messageColor}`}>
                {description && t(description)}
              </p>
            )}
          </div>

          {/* Close button */}
          <button
            onClick={handleClose}
            className="flex-shrink-0 rounded-lg p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Progress bar at the bottom */}
        <div className={`relative h-1 ${config.progressBg}`}>
          <div
            className={`absolute left-0 top-0 h-full ${config.progressFill} transition-all duration-75 ease-linear rounded-r-full`}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
};

// When the last toast was shown, and the last message (to drop exact repeats)
let lastToastAt = 0;
let lastToastKey = "";

export const ToasterService = {
  notify({ message, description, type = "info", duration = 3000 }: ToastOptions) {
    if (type === "error") {
      // Services name the field in front of its error ("status: ..."): that name means nothing on screen
      if (typeof message === "string") message = withoutFieldName(message);
      if (typeof description === "string") description = withoutFieldName(description);
    }
    const key = `${type}|${message}|${description ?? ""}`;
    const now = Date.now();
    if (key === lastToastKey && now - lastToastAt < 1500) {
      return;
    }
    lastToastAt = now;
    lastToastKey = key;
    if (!toastContainer) {
      toastContainer = document.createElement("div");
      // Bottom corner beside the sidebar: page and drawer buttons are at the top right and bottom right.
      // On phones the bottom has action bars, so there it sits under the header.
      toastContainer.className =
        "pointer-events-none fixed inset-x-4 top-16 z-[100001] flex flex-col gap-2 " +
        "sm:inset-x-auto sm:bottom-5 sm:left-5 sm:top-auto sm:w-96 lg:left-20";
      toastContainer.setAttribute("role", "status");
      toastContainer.setAttribute("aria-live", "polite");
      document.body.appendChild(toastContainer);
    }

    const toastDiv = document.createElement("div");
    toastContainer.appendChild(toastDiv);

    const root = createRoot(toastDiv);
    const handleClose = () => {
      root.unmount();
      toastContainer?.removeChild(toastDiv);
    };
    root.render(
      <Toast 
        message={message} 
        description={description}
        type={type} 
        duration={duration} 
        onClose={handleClose} 
      />
    );
  },

  success(message: string, description?: string, duration?: number) {
    this.notify({ message, description, type: "success", duration });
  },
  
  error(message: string, description?: string, duration?: number) {
    this.notify({ message, description, type: "error", duration });
  },
  
  warning(message: string, description?: string, duration?: number) {
    this.notify({ message, description, type: "warning", duration });
  },
  
  info(message: string, description?: string, duration?: number) {
    this.notify({ message, description, type: "info", duration });
  },

  /**
   * Safety net for API calls: shows the toast only if the page itself showed none since the request
   * started (checked shortly after, once the page's own handlers have run).
   */
  notifyIfPageSilent(type: "success" | "error", message: string, requestStartedAt: number) {
    window.setTimeout(() => {
      if (lastToastAt < requestStartedAt) {
        this.notify({ message, type });
      }
    }, 400);
  },

  noData(message = "No data found", description?: string, duration?: number) {
    this.notify({
      message,
      description: description || "The request was successful, but there is nothing to show right now.",
      type: "info",
      duration,
    });
  },
};



// // Success toast with progress bar at bottom
// ToasterService.success("Success", "Activity created successfully.");

// // Error toast
// ToasterService.error("Error", "Failed to connect to server.");

// // Warning toast
// ToasterService.warning("Warning", "Your session will expire soon.");

// // Info toast
// ToasterService.info("Information", "New version is available.");

// // With custom duration
// ToasterService.success("Success", "File uploaded successfully.", 5000);
