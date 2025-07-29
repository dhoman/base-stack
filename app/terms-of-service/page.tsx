import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function TermsOfServicePage() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl font-bold">Terms of Service</CardTitle>
          <p className="text-muted-foreground">
            Last updated: {new Date().toLocaleDateString()}
          </p>
        </CardHeader>
        <CardContent className="prose prose-slate max-w-none">
          <h2>1. Acceptance of Terms</h2>
          <p>
            By accessing or using Base Stack (&quot;the Service&quot;), you agree to be bound by these Terms of Service 
            (&quot;Terms&quot;). If you do not agree to these Terms, please do not use the Service.
          </p>

          <h2>2. Description of Service</h2>
          <p>
            Base Stack is a web-based todo list and task management application that allows users to create, 
            organize, and manage their tasks and projects. The Service includes features such as:
          </p>
          <ul>
            <li>Creating and managing todo lists</li>
            <li>Adding, editing, and completing tasks</li>
            <li>Organizing tasks with priorities and due dates</li>
            <li>User account management and authentication</li>
            <li>Data synchronization across devices</li>
          </ul>

          <h2>3. User Accounts</h2>
          
          <h3>3.1 Account Creation</h3>
          <p>
            To use certain features of the Service, you must create an account. You may register using your email 
            address or through supported social media platforms (Facebook, Google, etc.).
          </p>

          <h3>3.2 Account Security</h3>
          <p>
            You are responsible for maintaining the security of your account and password. You agree to notify us 
            immediately of any unauthorized use of your account.
          </p>

          <h3>3.3 Account Information</h3>
          <p>
            You agree to provide accurate, current, and complete information during registration and to update 
            such information as necessary to maintain its accuracy.
          </p>

          <h2>4. Acceptable Use</h2>
          
          <h3>4.1 Permitted Use</h3>
          <p>
            You may use the Service for lawful purposes only and in accordance with these Terms. You agree to use 
            the Service in a manner consistent with all applicable laws and regulations.
          </p>

          <h3>4.2 Prohibited Activities</h3>
          <p>You agree not to:</p>
          <ul>
            <li>Use the Service for any illegal or unauthorized purpose</li>
            <li>Violate any laws, regulations, or third-party rights</li>
            <li>Upload, post, or transmit any harmful, offensive, or inappropriate content</li>
            <li>Attempt to gain unauthorized access to the Service or other users&apos; accounts</li>
            <li>Interfere with or disrupt the Service or servers</li>
            <li>Use automated scripts, bots, or crawlers to access the Service</li>
            <li>Reverse engineer, decompile, or disassemble any part of the Service</li>
            <li>Remove or modify any proprietary notices or labels</li>
          </ul>

          <h2>5. User Content</h2>
          
          <h3>5.1 Your Content</h3>
          <p>
            You retain ownership of all content you create, upload, or store using the Service (&quot;User Content&quot;). 
            By using the Service, you grant us a limited, non-exclusive license to store, process, and display 
            your User Content solely for the purpose of providing the Service.
          </p>

          <h3>5.2 Content Responsibility</h3>
          <p>
            You are solely responsible for your User Content and the consequences of posting or publishing it. 
            You represent and warrant that you own or have the necessary rights to use your User Content.
          </p>

          <h3>5.3 Content Removal</h3>
          <p>
            We reserve the right to remove or disable access to any User Content that violates these Terms or 
            is otherwise objectionable, without prior notice.
          </p>

          <h2>6. Privacy</h2>
          <p>
            Your privacy is important to us. Please review our Privacy Policy, which explains how we collect, 
            use, and protect your information when you use the Service.
          </p>

          <h2>7. Intellectual Property</h2>
          
          <h3>7.1 Our Rights</h3>
          <p>
            The Service and its original content, features, and functionality are and will remain the exclusive 
            property of Base Stack and its licensors. The Service is protected by copyright, trademark, and other laws.
          </p>

          <h3>7.2 Trademarks</h3>
          <p>
            Base Stack and related logos are trademarks of our company. You may not use these trademarks without 
            our prior written consent.
          </p>

          <h2>8. Service Availability</h2>
          
          <h3>8.1 Uptime</h3>
          <p>
            While we strive to maintain high availability, we do not guarantee that the Service will be available 
            at all times. The Service may be temporarily unavailable due to maintenance, updates, or technical issues.
          </p>

          <h3>8.2 Modifications</h3>
          <p>
            We reserve the right to modify, suspend, or discontinue the Service (or any part thereof) at any time, 
            with or without notice.
          </p>

          <h2>9. Fees and Payment</h2>
          
          <h3>9.1 Free Service</h3>
          <p>
            Base Stack is currently provided free of charge. We reserve the right to introduce paid features or 
            subscription plans in the future with appropriate notice.
          </p>

          <h3>9.2 Future Billing</h3>
          <p>
            If we introduce paid features, billing terms will be clearly communicated, and you will have the option 
            to accept or decline such features.
          </p>

          <h2>10. Termination</h2>
          
          <h3>10.1 Termination by You</h3>
          <p>
            You may terminate your account at any time by contacting us or using the account deletion feature 
            within the Service.
          </p>

          <h3>10.2 Termination by Us</h3>
          <p>
            We may terminate or suspend your account immediately, without prior notice, if you breach these Terms 
            or engage in prohibited activities.
          </p>

          <h3>10.3 Effect of Termination</h3>
          <p>
            Upon termination, your right to use the Service will cease immediately. We will delete your account 
            and User Content within a reasonable time period, subject to legal retention requirements.
          </p>

          <h2>11. Disclaimers</h2>
          <p>
            THE SERVICE IS PROVIDED &quot;AS IS&quot; AND &quot;AS AVAILABLE&quot; WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS 
            OR IMPLIED. WE DISCLAIM ALL WARRANTIES, INCLUDING BUT NOT LIMITED TO IMPLIED WARRANTIES OF MERCHANTABILITY, 
            FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT.
          </p>

          <h2>12. Limitation of Liability</h2>
          <p>
            TO THE MAXIMUM EXTENT PERMITTED BY LAW, IN NO EVENT SHALL BASE STACK BE LIABLE FOR ANY INDIRECT, 
            INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS OR REVENUES, WHETHER 
            INCURRED DIRECTLY OR INDIRECTLY, OR ANY LOSS OF DATA, USE, GOODWILL, OR OTHER INTANGIBLE LOSSES.
          </p>

          <h2>13. Indemnification</h2>
          <p>
            You agree to indemnify and hold Base Stack harmless from any claims, damages, or expenses arising from 
            your use of the Service, your User Content, or your violation of these Terms.
          </p>

          <h2>14. Governing Law</h2>
          <p>
            These Terms shall be governed by and construed in accordance with the laws of the jurisdiction where 
            Base Stack operates, without regard to conflict of law principles.
          </p>

          <h2>15. Dispute Resolution</h2>
          <p>
            Any disputes arising from these Terms or your use of the Service will be resolved through binding 
            arbitration, except where prohibited by law.
          </p>

          <h2>16. Changes to Terms</h2>
          <p>
            We reserve the right to modify these Terms at any time. We will notify users of any material changes 
            by posting the updated Terms on this page and updating the &quot;Last updated&quot; date. Your continued use of 
            the Service after such changes constitutes acceptance of the updated Terms.
          </p>

          <h2>17. Severability</h2>
          <p>
            If any provision of these Terms is found to be unenforceable or invalid, that provision will be limited 
            or eliminated to the minimum extent necessary so that these Terms will otherwise remain in full force 
            and effect.
          </p>

          <h2>18. Contact Information</h2>
          <p>
            If you have any questions about these Terms, please contact us at:
          </p>
          <div className="bg-gray-50 p-4 rounded-lg">
            <p><strong>Email:</strong> legal@khronos.io</p>
            <p><strong>Website:</strong> basestack.khronos.io</p>
          </div>

          <div className="mt-8 p-4 bg-blue-50 rounded-lg">
            <p className="text-sm text-blue-800">
              <strong>Note:</strong> These terms of service are designed to protect both users and the service provider. 
              They comply with standard industry practices and platform requirements. For specific legal advice, 
              please consult with a qualified attorney.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}