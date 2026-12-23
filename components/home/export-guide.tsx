'use client';

import { useState } from 'react';
import { HelpCircle, ExternalLink, Download, X, Smartphone, Apple, MonitorSmartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface ExportGuideProps {
  variant?: 'modal' | 'inline' | 'tooltip';
  onClose?: () => void;
}

export function ExportGuide({ variant = 'inline', onClose }: ExportGuideProps) {
  const steps = [
    {
      number: 1,
      title: 'Log in to Goodreads',
      description: 'Go to goodreads.com and sign in to your account',
    },
    {
      number: 2,
      title: 'Go to Export Page',
      description: 'Click the link below or navigate to My Books → Import and Export',
      link: 'https://www.goodreads.com/review/import',
    },
    {
      number: 3,
      title: 'Click "Export Library"',
      description: 'Find the export section and click the export button',
    },
    {
      number: 4,
      title: 'Download CSV File',
      description: 'Wait for the export to complete, then download your file',
    },
    {
      number: 5,
      title: 'Upload Here',
      description: 'Drag and drop your CSV file into the upload area above',
    },
  ];

  if (variant === 'modal') {
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/60 p-4" role="dialog" aria-modal="true" aria-label="How to get your CSV">
        <Card className="w-full max-w-lg max-h-[90vh] overflow-auto text-left">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <Download className="w-5 h-5" />
              How to get your CSV
            </CardTitle>
            {onClose && (
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
                <X className="w-5 h-5" />
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <GuideSources steps={steps} />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg font-bold flex items-center gap-2">
          <Download className="w-5 h-5" />
          How to get your CSV
        </CardTitle>
      </CardHeader>
      <CardContent>
        <GuideSources steps={steps} />
      </CardContent>
    </Card>
  );
}

type Step = { number: number; title: string; description: string; link?: string };

const STORYGRAPH_EXPORT_URL = 'https://app.thestorygraph.com/user-export';

const STORYGRAPH_STEPS: Step[] = [
  { number: 1, title: 'Log in to StoryGraph', description: 'Go to app.thestorygraph.com in your browser and sign in' },
  { number: 2, title: 'Open the export page', description: 'Use the link below, or go to Manage Account and choose "Export StoryGraph Library"', link: STORYGRAPH_EXPORT_URL },
  { number: 3, title: 'Choose "Generate export"', description: 'It can take a few minutes. StoryGraph emails you when it is ready' },
  { number: 4, title: 'Download the CSV file', description: 'Refresh the export page and download your file' },
  { number: 5, title: 'Upload it here', description: 'Come back to this page and pick the file' },
];

/** The export steps for each site the app can read a file from. */
function GuideSources({ steps }: { steps: Step[] }) {
  return (
    <Tabs defaultValue="goodreads" className="w-full">
      <TabsList className="mb-4 grid w-full grid-cols-2">
        <TabsTrigger value="goodreads">Goodreads</TabsTrigger>
        <TabsTrigger value="storygraph">StoryGraph</TabsTrigger>
      </TabsList>
      <TabsContent value="goodreads">
        <ExportSteps steps={steps} />
      </TabsContent>
      <TabsContent value="storygraph" className="space-y-4">
        <StepList steps={STORYGRAPH_STEPS} />
        <div className="border-t pt-4">
          <Button asChild className="w-full gap-2">
            <a href={STORYGRAPH_EXPORT_URL} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
              Go to the StoryGraph export page
            </a>
          </Button>
        </div>
      </TabsContent>
    </Tabs>
  );
}

function ExportSteps({ steps }: { steps: Step[] }) {
  const mobileStepsIOS = [
    { number: 1, title: 'Open Goodreads in Safari', description: 'Go to goodreads.com and sign in (use Safari, not the app)' },
    { number: 2, title: 'Go to Export Page', description: 'Navigate to My Books → Import and Export', link: 'https://www.goodreads.com/review/import' },
    { number: 3, title: 'Tap "Export Library"', description: 'Wait for export to complete, then tap the download link' },
    { number: 4, title: 'Copy the Link', description: 'In the library_export file, tap Share (↑) then Copy' },
    { number: 5, title: 'Paste in New Tab', description: 'Open a new Safari tab, paste the URL — tap Download when prompted and save the file to your device' },
    { number: 6, title: 'Upload Here', description: 'Return to this site, tap "Browse" and select your CSV' },
  ];

  const mobileStepsAndroid = [
    { number: 1, title: 'Open Goodreads in Chrome', description: 'Go to goodreads.com and sign in (use Chrome, not the app)' },
    { number: 2, title: 'Go to Export Page', description: 'Navigate to My Books → Import and Export', link: 'https://www.goodreads.com/review/import' },
    { number: 3, title: 'Click "Export Library"', description: 'Tap the export button and wait for it to complete' },
    { number: 4, title: 'Download the File', description: 'Long-press the download link and select "Download link"' },
    { number: 5, title: 'Find in Downloads', description: 'The file will be in your Downloads folder' },
    { number: 6, title: 'Upload Here', description: 'Return to this site, tap "Browse" and select your CSV from Downloads' },
  ];

  return (
    <div className="space-y-4">
      <Tabs defaultValue="desktop" className="w-full">
        <TabsList className="grid w-full grid-cols-3 mb-4">
          <TabsTrigger value="desktop" className="text-xs sm:text-sm">
            <MonitorSmartphone className="w-4 h-4 mr-1 hidden sm:inline" aria-hidden="true" />
            Desktop
          </TabsTrigger>
          <TabsTrigger value="ios" className="text-xs sm:text-sm">
            <Apple className="w-4 h-4 mr-1 hidden sm:inline" />
            iPhone
          </TabsTrigger>
          <TabsTrigger value="android" className="text-xs sm:text-sm">
            <Smartphone className="w-4 h-4 mr-1 hidden sm:inline" />
            Android
          </TabsTrigger>
        </TabsList>

        <TabsContent value="desktop">
          <StepList steps={steps} />
        </TabsContent>

        <TabsContent value="ios">
          <div className="mb-3 rounded-2xl border-2 border-ink bg-sun p-3">
            <p className="text-[13px] text-ink">
              <strong>Important:</strong> Use Safari (not the app) and stay logged in throughout
            </p>
          </div>
          <StepList steps={mobileStepsIOS} />
        </TabsContent>

        <TabsContent value="android">
          <div className="mb-3 rounded-2xl border-2 border-ink bg-sun p-3">
            <p className="text-[13px] text-ink">
              Tip: Use Chrome browser, not the Goodreads app
            </p>
          </div>
          <StepList steps={mobileStepsAndroid} />
        </TabsContent>
      </Tabs>
      
      <div className="pt-4 border-t">
        <Button asChild className="w-full gap-2">
          <a href="https://www.goodreads.com/review/import" target="_blank" rel="noopener noreferrer">
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
            Go to the Goodreads export page
          </a>
        </Button>
      </div>
    </div>
  );
}

function StepList({ steps }: { steps: Step[] }) {
  return (
    <div className="space-y-3">
      {steps.map((step) => (
        <div key={step.number} className="flex gap-3">
          <div className="flex-shrink-0 w-8 h-8 rounded-full border-2 border-ink bg-sun flex items-center justify-center">
            <span className="text-xs font-bold text-ink">{step.number}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-foreground">{step.title}</p>
            <p className="text-[13px] text-ink-muted">{step.description}</p>
            {step.link && (
              <a
                href={step.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[13px] font-semibold underline decoration-2 underline-offset-4 mt-1"
              >
                Open Export Page
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ExportGuideButton({ label = 'Where do I get my CSV?' }: { label?: string }) {
  const [showGuide, setShowGuide] = useState(false);

  return (
    <>
      <button
        onClick={() => setShowGuide(true)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold text-ink underline decoration-2 underline-offset-4 hover:decoration-coral"
      >
        <HelpCircle className="w-4 h-4" aria-hidden="true" />
        {label}
      </button>
      
      {showGuide && (
        <ExportGuide variant="modal" onClose={() => setShowGuide(false)} />
      )}
    </>
  );
}
