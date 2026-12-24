import type { Row } from '../engine/history'
import { computeCalibrationBuckets, computeRelativeDifference, formatRelativeDiff } from '../data/metrics'
import { Table } from './Table'

interface CalibrationCardProps {
  matches: readonly Row[]
  numBuckets?: number
}

export function CalibrationCard({ matches, numBuckets = 10 }: CalibrationCardProps) {
  const buckets = computeCalibrationBuckets(matches, numBuckets)

  const columns = [
    { header: 'Probability Range', type: 'string' as const },
    { header: 'Predicted', type: 'number' as const },
    { header: 'Observed', type: 'number' as const },
    { header: 'Difference', type: 'number' as const },
    { header: 'Count', type: 'number' as const }
  ]

  const rows = buckets.map((bucket) => {
    const relativeDifference = computeRelativeDifference(bucket.predictedWinRate, bucket.observedWinRate)

    return [
      {
        simple: `${(bucket.minProb * 100).toFixed(0)}%-${(bucket.maxProb * 100).toFixed(0)}%`,
        rendered: `${(bucket.minProb * 100).toFixed(0)}% - ${(bucket.maxProb * 100).toFixed(0)}%`
      },
      {
        simple: bucket.predictedWinRate,
        rendered: `${(bucket.predictedWinRate * 100).toFixed(1)}%`
      },
      {
        simple: bucket.observedWinRate,
        rendered: `${(bucket.observedWinRate * 100).toFixed(1)}%`
      },
      {
        simple: relativeDifference,
        rendered: (
          <span className="font-medium">
            {formatRelativeDiff(relativeDifference)}
          </span>
        )
      },
      {
        simple: bucket.count,
        rendered: bucket.count
      }
    ]
  })

  return (
    <section>
      <h2 className="px-4 pb-2 text-lg font-semibold md:px-0">Model Calibration</h2>
      <Table label="Model Calibration" columns={columns} rows={rows} />
    </section>
  )
}
