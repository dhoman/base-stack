import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function PrivacyPolicyPage() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl font-bold">Privacy Policy</CardTitle>
          <p className="text-muted-foreground">
            Last updated: {new Date().toLocaleDateString()}
          </p>
        </CardHeader>
        <CardContent className="prose prose-slate max-w-none">
          <h2>1. Introduction</h2>
          <p>
            Base Stack (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;) respects your privacy and is committed to protecting your personal data. 
            This privacy policy explains how we collect, use, and safeguard your information when you use our application 
            and services.
          </p>

          <h2>2. Information We Collect</h2>
          
          <h3>2.1 Information You Provide</h3>
          <ul>
            <li><strong>Account Information:</strong> Name, email address, and profile information when you create an account</li>
            <li><strong>Content:</strong> Todo lists, tasks, and other content you create within the application</li>
            <li><strong>Communications:</strong> Messages you send to us for support or feedback</li>
          </ul>

          <h3>2.2 Information We Collect Automatically</h3>
          <ul>
            <li><strong>Usage Data:</strong> How you interact with our application, features used, and time spent</li>
            <li><strong>Device Information:</strong> Browser type, operating system, IP address, and device identifiers</li>
            <li><strong>Log Data:</strong> Server logs, error reports, and performance metrics</li>
          </ul>

          <h3>2.3 Information from Third Parties</h3>
          <ul>
            <li><strong>Social Media:</strong> Profile information from social media platforms when you use social login (Facebook, Google, etc.)</li>
            <li><strong>Authentication Services:</strong> Information from Clerk for authentication and user management</li>
          </ul>

          <h2>3. How We Use Your Information</h2>
          <p>We use your information to:</p>
          <ul>
            <li>Provide, maintain, and improve our services</li>
            <li>Create and manage your account</li>
            <li>Store and sync your todo lists and tasks</li>
            <li>Authenticate your identity and prevent fraud</li>
            <li>Send important updates about your account or our services</li>
            <li>Provide customer support</li>
            <li>Analyze usage patterns to improve our application</li>
            <li>Comply with legal obligations</li>
          </ul>

          <h2>4. Information Sharing and Disclosure</h2>
          <p>We do not sell, trade, or rent your personal information. We may share your information only in these circumstances:</p>
          <ul>
            <li><strong>Service Providers:</strong> With trusted third-party services that help us operate our application (Convex for database and backend, Clerk for authentication)</li>
            <li><strong>Legal Requirements:</strong> When required by law, court order, or government regulation</li>
            <li><strong>Business Transfers:</strong> In connection with a merger, acquisition, or sale of assets</li>
            <li><strong>Safety and Security:</strong> To protect the rights, property, or safety of our users or others</li>
          </ul>

          <h2>5. Data Storage and Security</h2>
          <p>
            We implement appropriate technical and organizational security measures to protect your personal information 
            against unauthorized access, alteration, disclosure, or destruction. Your data is stored securely using 
            industry-standard encryption and access controls.
          </p>
          <p>
            We retain your personal information only as long as necessary to provide our services or as required by law. 
            When you delete your account, we will delete your personal information within 30 days, except where we are 
            required to retain it for legal purposes.
          </p>

          <h2>6. Your Rights and Choices</h2>
          <p>You have the right to:</p>
          <ul>
            <li><strong>Access:</strong> Request a copy of the personal information we hold about you</li>
            <li><strong>Correction:</strong> Update or correct your personal information</li>
            <li><strong>Deletion:</strong> Request deletion of your personal information</li>
            <li><strong>Portability:</strong> Receive your data in a structured, machine-readable format</li>
            <li><strong>Objection:</strong> Object to certain processing of your personal information</li>
            <li><strong>Withdrawal:</strong> Withdraw consent where processing is based on consent</li>
          </ul>
          <p>
            To exercise these rights, please contact us using the information provided in the &quot;Contact Us&quot; section below.
          </p>

          <h2>7. Cookies and Tracking Technologies</h2>
          <p>
            We use cookies and similar tracking technologies to enhance your experience, remember your preferences, 
            and analyze how our application is used. You can control cookie settings through your browser preferences.
          </p>

          <h2>8. Third-Party Services</h2>
          <p>
            Our application integrates with third-party services including:
          </p>
          <ul>
            <li><strong>Clerk:</strong> For authentication and user management</li>
            <li><strong>Convex:</strong> For database and backend services</li>
            <li><strong>Social Media Platforms:</strong> For social login features</li>
          </ul>
          <p>
            These services have their own privacy policies, and we encourage you to review them.
          </p>

          <h2>9. Children&apos;s Privacy</h2>
          <p>
            Our services are not intended for children under 13 years of age. We do not knowingly collect personal 
            information from children under 13. If we become aware that a child under 13 has provided us with personal 
            information, we will delete such information immediately.
          </p>

          <h2>10. International Data Transfers</h2>
          <p>
            Your information may be transferred to and processed in countries other than your own. We ensure that 
            such transfers comply with applicable data protection laws and implement appropriate safeguards.
          </p>

          <h2>11. Changes to This Policy</h2>
          <p>
            We may update this privacy policy from time to time. We will notify you of any material changes by 
            posting the new policy on this page and updating the &quot;Last updated&quot; date. Your continued use of our 
            services after such changes constitutes acceptance of the updated policy.
          </p>

          <h2>12. Contact Us</h2>
          <p>
            If you have any questions about this privacy policy or our privacy practices, please contact us at:
          </p>
          <div className="bg-gray-50 p-4 rounded-lg">
            <p><strong>Email:</strong> privacy@khronos.io</p>
            <p><strong>Website:</strong> basestack.khronos.io</p>
          </div>

          <div className="mt-8 p-4 bg-blue-50 rounded-lg">
            <p className="text-sm text-blue-800">
              <strong>Note:</strong> This privacy policy is designed to comply with general data protection regulations 
              including GDPR, CCPA, and Facebook&apos;s Platform Policy requirements. For specific legal advice, please 
              consult with a qualified attorney.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}