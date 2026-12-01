import { Area, AreaChart, CartesianGrid, ResponsiveContainer, XAxis, YAxis } from 'recharts';

export interface PhiPoint {
  time: string;
  value: number;
  upper: number;
  lower: number;
}

export default function SentinelChart({ data }: { data: PhiPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
        <XAxis dataKey="time" hide />
        <YAxis hide domain={['auto', 'auto']} />
        <Area type="monotone" dataKey="value" stroke="#3b82f6" fill="#3b82f620" />
      </AreaChart>
    </ResponsiveContainer>
  );
}
