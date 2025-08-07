import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Trash2, Download, AlertTriangle, CheckCircle } from "lucide-react";

// Force dynamic rendering to avoid Clerk validation during build
export const dynamic = 'force-dynamic';

export default function DataDeletionPage() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl font-bold flex items-center gap-2">
            <Trash2 className="h-8 w-8" />
            User Data Deletion Instructions
          </CardTitle>
          <p className="text-muted-foreground">
            How to request deletion of your personal data from Base Stack
          </p>
        </CardHeader>
        <CardContent className="prose prose-slate max-w-none">
          
          <div className="not-prose bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 mt-1 flex-shrink-0" />
              <div>
                <h3 className="text-amber-800 font-semibold mb-2">Important Notice</h3>
                <p className="text-amber-700 text-sm">
                  Data deletion is permanent and cannot be undone. Please ensure you have downloaded 
                  any data you wish to keep before proceeding with deletion.
                </p>
              </div>
            </div>
          </div>

          <h2>What Data We Store</h2>
          <p>Base Stack stores the following types of personal data about you:</p>
          <ul>
            <li><strong>Account Information:</strong> Your name, email address, and profile information</li>
            <li><strong>Authentication Data:</strong> Login credentials and social media account connections</li>
            <li><strong>Application Data:</strong> Your todo lists, tasks, and any content you create</li>
            <li><strong>Usage Data:</strong> How you interact with our application (logs, analytics)</li>
            <li><strong>Technical Data:</strong> IP addresses, browser information, and device identifiers</li>
          </ul>

          <h2>Your Data Rights</h2>
          <p>Under applicable data protection laws (GDPR, CCPA, etc.), you have the right to:</p>
          <div className="not-prose grid grid-cols-1 md:grid-cols-2 gap-4 my-6">
            <div className="border rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <Download className="h-4 w-4 text-blue-600" />
                <h3 className="font-semibold">Data Portability</h3>
              </div>
              <p className="text-sm text-muted-foreground">
                Download a copy of all your personal data in a machine-readable format
              </p>
            </div>
            <div className="border rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <Trash2 className="h-4 w-4 text-red-600" />
                <h3 className="font-semibold">Data Deletion</h3>
              </div>
              <p className="text-sm text-muted-foreground">
                Request complete deletion of your personal data from our systems
              </p>
            </div>
          </div>

          <h2>Data Deletion Methods</h2>
          
          <h3>Method 1: Self-Service Account Deletion (Recommended)</h3>
          <div className="not-prose bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
            <div className="flex items-start gap-3">
              <CheckCircle className="h-5 w-5 text-green-600 mt-1" />
              <div>
                <h4 className="font-semibold text-green-800 mb-2">Fastest Method</h4>
                <p className="text-green-700 text-sm mb-3">
                  Delete your account and all associated data immediately through the application.
                </p>
                <ol className="text-sm text-green-700 space-y-1">
                  <li>1. Log into your Base Stack account</li>
                  <li>2. Go to Account Settings or Profile</li>
                  <li>3. Look for &quot;Delete Account&quot; or &quot;Data Deletion&quot; option</li>
                  <li>4. Follow the confirmation steps</li>
                  <li>5. Your data will be deleted within 24 hours</li>
                </ol>
              </div>
            </div>
          </div>

          <h3>Method 2: Email Request</h3>
          <p>If you cannot access your account or prefer to request deletion via email:</p>
          
          <div className="not-prose bg-gray-50 border rounded-lg p-4 mb-4">
            <h4 className="font-semibold mb-3">Send an email to: <span className="text-blue-600">privacy@khronos.io</span></h4>
            <p className="text-sm text-muted-foreground mb-3">Include the following information in your email:</p>
            <ul className="text-sm space-y-1">
              <li>• <strong>Subject:</strong> &quot;Data Deletion Request - [Your Email]&quot;</li>
              <li>• <strong>Your full name</strong> as registered in the account</li>
              <li>• <strong>Email address</strong> associated with your account</li>
              <li>• <strong>Reason for deletion</strong> (optional)</li>
              <li>• <strong>Confirmation statement:</strong> &quot;I request complete deletion of my personal data&quot;</li>
            </ul>
          </div>

          <h3>Method 3: Social Media Platform Request</h3>
          <p>
            If you signed up using Facebook, Google, or another social media platform, you can also request 
            data deletion through their platforms:
          </p>
          <ul>
            <li><strong>Facebook:</strong> Go to Settings & Privacy → Settings → Apps and Websites → Base Stack → Remove</li>
            <li><strong>Google:</strong> Go to Google Account → Data & Privacy → Third-party apps → Base Stack → Delete</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            Note: This will revoke access but you should still contact us directly to ensure complete data deletion.
          </p>

          <h2>What Happens When You Request Deletion</h2>
          
          <div className="not-prose">
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-3 border rounded-lg">
                <div className="bg-blue-100 rounded-full p-1">
                  <span className="block w-6 h-6 bg-blue-600 rounded-full text-white text-xs flex items-center justify-center font-semibold">1</span>
                </div>
                <div>
                  <h4 className="font-semibold">Immediate Actions (Within 24 hours)</h4>
                  <ul className="text-sm text-muted-foreground mt-1 space-y-1">
                    <li>• Your account is deactivated and login is disabled</li>
                    <li>• Your profile becomes inaccessible to other users</li>
                    <li>• We send you a confirmation email</li>
                  </ul>
                </div>
              </div>
              
              <div className="flex items-start gap-3 p-3 border rounded-lg">
                <div className="bg-blue-100 rounded-full p-1">
                  <span className="block w-6 h-6 bg-blue-600 rounded-full text-white text-xs flex items-center justify-center font-semibold">2</span>
                </div>
                <div>
                  <h4 className="font-semibold">Data Deletion (Within 30 days)</h4>
                  <ul className="text-sm text-muted-foreground mt-1 space-y-1">
                    <li>• All your todo lists and tasks are permanently deleted</li>
                    <li>• Your account information is removed from our database</li>
                    <li>• Authentication tokens are revoked and deleted</li>
                    <li>• Cached data is purged from our systems</li>
                  </ul>
                </div>
              </div>
              
              <div className="flex items-start gap-3 p-3 border rounded-lg">
                <div className="bg-blue-100 rounded-full p-1">
                  <span className="block w-6 h-6 bg-blue-600 rounded-full text-white text-xs flex items-center justify-center font-semibold">3</span>
                </div>
                <div>
                  <h4 className="font-semibold">Complete Process (Within 90 days)</h4>
                  <ul className="text-sm text-muted-foreground mt-1 space-y-1">
                    <li>• Backup copies are identified and deleted</li>
                    <li>• Log files containing your data are purged</li>
                    <li>• Third-party service providers are notified to delete your data</li>
                    <li>• Final confirmation email is sent</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          <h2>Data We Cannot Delete</h2>
          <p>Some data may be retained for legal or security reasons:</p>
          <ul>
            <li><strong>Legal Requirements:</strong> Data required by law to be retained (tax records, etc.)</li>
            <li><strong>Security Logs:</strong> Anonymized security logs for fraud prevention (personal identifiers removed)</li>
            <li><strong>Aggregated Analytics:</strong> Anonymized usage statistics that cannot be linked back to you</li>
            <li><strong>Financial Records:</strong> Transaction records if you had paid services (anonymized after required period)</li>
          </ul>

          <h2>Verification Process</h2>
          <p>
            To protect your privacy and prevent unauthorized deletions, we may need to verify your identity before 
            processing your request. This may involve:
          </p>
          <ul>
            <li>Confirming your email address</li>
            <li>Asking security questions about your account</li>
            <li>Requesting additional identification for high-value accounts</li>
          </ul>

          <h2>Timeline and Confirmation</h2>
          <div className="not-prose bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="font-semibold text-blue-800 mb-2">Expected Timeline:</h3>
            <ul className="text-blue-700 text-sm space-y-1">
              <li>• <strong>Email requests:</strong> Processed within 72 hours</li>
              <li>• <strong>Account deactivation:</strong> Within 24 hours</li>
              <li>• <strong>Complete data deletion:</strong> Within 30 days</li>
              <li>• <strong>Confirmation email:</strong> Sent once deletion is complete</li>
            </ul>
          </div>

          <h2>Need Help?</h2>
          <p>
            If you have questions about the data deletion process or need assistance, please contact our 
            privacy team:
          </p>
          <div className="not-prose bg-gray-50 p-4 rounded-lg">
            <p><strong>Email:</strong> privacy@khronos.io</p>
            <p><strong>Subject Line:</strong> &quot;Data Deletion Support&quot;</p>
            <p><strong>Response Time:</strong> We aim to respond within 48 hours</p>
          </div>

          <div className="not-prose mt-8 p-4 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-red-600 mt-1" />
              <div>
                <h3 className="text-red-800 font-semibold mb-2">Final Reminder</h3>
                <p className="text-red-700 text-sm">
                  Data deletion is irreversible. Once your data is deleted, it cannot be recovered. Please ensure 
                  you have exported any important information before proceeding with deletion.
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}